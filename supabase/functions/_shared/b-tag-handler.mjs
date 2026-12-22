import {
  DomainError,
  object,
  parseGarmentSubject,
  parseGarmentTags,
  text,
} from '../../../src/contracts/wardrobe/index.ts';

const IMAGE_BUCKET = 'garment-images';

export function createTagHandler({
  url,
  publishableKey,
  allowedOrigins = [],
  ai,
  fetcher = fetch,
}) {
  const base = (url ?? '').replace(/\/$/, '');

  return async function handler(request) {
    const origin = request.headers.get('origin');
    const headers = {
      'Content-Type': 'application/json',
      Vary: 'Origin',
      'Cache-Control': 'no-store',
    };
    if (origin && allowedOrigins.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] =
        'authorization, apikey, content-type, x-client-info';
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    }
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    if (origin && !allowedOrigins.includes(origin)) {
      return reply(
        {
          ok: false,
          error: { code: 'ORIGIN_DENIED', message: 'Origen no permitido.', retryable: false },
        },
        403,
      );
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') {
      return reply(
        { ok: false, error: { code: 'METHOD', message: 'Método no permitido.', retryable: false } },
        405,
      );
    }

    try {
      if (!base || !publishableKey) {
        throw new DomainError('CONFIGURATION', 'El servicio todavía no está configurado.');
      }
      const token = request.headers.get('authorization') ?? '';
      if (!/^Bearer \S+$/.test(token)) {
        throw new DomainError('AUTH_REQUIRED', 'Inicia sesión para etiquetar tus prendas.');
      }

      async function backend(path, options = {}) {
        const response = await fetcher(base + path, {
          ...options,
          headers: {
            apikey: publishableKey,
            Authorization: token,
            'Content-Type': 'application/json',
            ...options.headers,
          },
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            throw new DomainError('AUTH_REQUIRED', 'La sesión ha caducado o no tienes acceso.');
          }
          if (response.status === 404) {
            throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
          }
          throw new DomainError(
            'SERVICE_UNAVAILABLE',
            'No se ha podido cargar la prenda.',
            response.status >= 500,
          );
        }
        return response.status === 204 ? null : response.json();
      }

      const body = object(await request.json().catch(() => null));
      const garmentId = text(body.garmentId, 'prenda', 100);

      const user = await backend('/auth/v1/user');
      const userId = text(user.id, 'sesión', 100);

      const rows = await backend(
        '/rest/v1/garments?select=image_path&id=eq.' +
          encodeURIComponent(garmentId) +
          '&user_id=eq.' +
          encodeURIComponent(userId) +
          '&limit=1',
      );
      if (!Array.isArray(rows) || rows.length === 0) {
        throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      }
      const imagePath = text(rows[0].image_path, 'imagen', 500);

      const signedBody = await backend(
        '/storage/v1/object/sign/' + IMAGE_BUCKET + '/' + imagePath,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiresIn: 120 }),
        },
      );
      const signed = typeof signedBody?.signedURL === 'string' ? signedBody.signedURL : '';
      if (!signed) {
        throw new DomainError('SERVICE_UNAVAILABLE', 'No se ha podido preparar la imagen.', true);
      }
      const imageUrl = /^https?:\/\//.test(signed) ? signed : base + '/storage/v1' + signed;

      const suggestion = await ai.tag({ imageUrl, userId });
      const subject = parseGarmentSubject(suggestion);
      if (subject === 'no_garment') {
        throw new DomainError(
          'NOT_A_GARMENT',
          'No hemos detectado ninguna prenda en la foto. Prueba con una sola prenda.',
        );
      }
      if (subject === 'multiple_garments') {
        throw new DomainError(
          'MULTIPLE_GARMENTS',
          'Hemos detectado varias prendas. Haz la foto con una sola.',
        );
      }
      let tags;
      try {
        tags = parseGarmentTags(suggestion);
      } catch {
        throw new DomainError(
          'INVALID_AI_RESPONSE',
          'La etiqueta automática no es válida. Rellénala a mano.',
          true,
        );
      }

      return reply({ ok: true, data: tags });
    } catch (error) {
      if (error instanceof DomainError) {
        const status =
          error.code === 'AUTH_REQUIRED'
            ? 401
            : error.code === 'NOT_FOUND'
              ? 404
              : error.code === 'ORIGIN_DENIED'
                ? 403
                : error.code === 'NOT_A_GARMENT' || error.code === 'MULTIPLE_GARMENTS'
                  ? 422
                  : 400;
        return reply(
          {
            ok: false,
            error: { code: error.code, message: error.message, retryable: error.retryable },
          },
          status,
        );
      }
      return reply(
        {
          ok: false,
          error: {
            code: 'AI_UNAVAILABLE',
            message: 'No hemos podido analizar la prenda.',
            retryable: true,
          },
        },
        502,
      );
    }
  };
}
