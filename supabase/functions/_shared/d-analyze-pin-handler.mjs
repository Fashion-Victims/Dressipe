import {
  AnalyzePinError,
  parseAnalyzePinRequest,
  parseLookPieces,
} from '../../../src/contracts/lookbook/analyzePin.ts';
import { resolvePinImage } from './d-analyze-pin-image.mjs';
import { readPinRequest } from './d-analyze-pin-body.mjs';

export function createAnalyzePinHandler({
  url,
  publishableKey,
  allowedOrigins = /** @type {string[]} */ ([]),
  ai,
  fetcher = fetch,
  resolveImage = resolvePinImage,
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
        if (response.status === 401 || response.status === 403) {
          throw new AnalyzePinError('AUTH_REQUIRED', 'La sesión ha caducado o no tienes acceso.');
        }
        throw new AnalyzePinError('SERVICE_UNAVAILABLE', 'No se ha podido validar la sesión.', true);
      }
      const user = await response.json().catch(() => null);
      if (!user || typeof user.id !== 'string' || !user.id.trim()) {
        throw new AnalyzePinError('AUTH_REQUIRED', 'No se ha podido verificar tu sesión.');
      }
      const body = await readPinRequest(request);
      const input = await resolveImage(parseAnalyzePinRequest(body));
      const suggestion = await ai.analyze(input);
      const pieces = parseLookPieces(suggestion);
      return reply({ ok: true, data: { pieces, mode: 'real' } });
    } catch (error) {
      if (error instanceof AnalyzePinError) {
        const status = {
          AUTH_REQUIRED: 401, ORIGIN_DENIED: 403, IMAGE_TOO_LARGE: 413,
          UNSUPPORTED_IMAGE: 415, AI_BUSY: 429, INVALID_AI_RESPONSE: 502,
          AI_UNAVAILABLE: 502, AI_NOT_CONFIGURED: 503, SERVICE_UNAVAILABLE: 503,
          CONFIGURATION: 503,
        }[error.code] ?? 400;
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
