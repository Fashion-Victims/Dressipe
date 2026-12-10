import {
  AnalyzePinError,
  parseAnalyzePinRequest,
  parseLookPieces,
} from '../../../src/contracts/lookbook/analyzePin.ts';

export function createAnalyzePinHandler({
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
        throw new AnalyzePinError('CONFIGURATION', 'El servicio todavía no está configurado.');
      }
      if (Number(request.headers.get('content-length') ?? 0) > 12 * 1024 * 1024) {
        throw new AnalyzePinError('IMAGE_TOO_LARGE', 'La imagen es demasiado grande.');
      }
      const token = request.headers.get('authorization') ?? '';
      if (!/^Bearer \S+$/.test(token)) {
        throw new AnalyzePinError('AUTH_REQUIRED', 'Inicia sesión para analizar un look.');
      }
      let response;
      try {
        response = await fetcher(base + '/auth/v1/user', {
          method: 'GET',
          headers: { apikey: publishableKey, Authorization: token },
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        throw new AnalyzePinError(
          'SERVICE_UNAVAILABLE',
          'No se ha podido validar la sesión.',
          true,
        );
      }
      if (!response.ok) {
        throw new AnalyzePinError('AUTH_REQUIRED', 'La sesión ha caducado o no tienes acceso.');
      }

      const body = await request.json().catch(() => null);
      const input = parseAnalyzePinRequest(body);
      const suggestion = await ai.analyze(input);
      const pieces = parseLookPieces(suggestion);
      return reply({ ok: true, data: { pieces, mode: 'real' } });
    } catch (error) {
      if (error instanceof AnalyzePinError) {
        const status =
          error.code === 'AUTH_REQUIRED'
            ? 401
            : error.code === 'ORIGIN_DENIED'
              ? 403
              : error.code === 'IMAGE_TOO_LARGE'
                ? 413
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
            message: 'No hemos podido analizar la imagen.',
            retryable: true,
          },
        },
        502,
      );
    }
  };
}
