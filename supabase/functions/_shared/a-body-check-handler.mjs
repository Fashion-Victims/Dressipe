// US-03 (#19): `check-body-photo` handler. Needs a signed-in user; the photo is checked in
// memory and never stored here (the upload to body-photos happens later, from the app).
import {
  judgeBodyPhoto,
  parseBodyCheckRequest,
  parseBodyCheckVerdict,
} from '../../../src/contracts/account/bodyPhotoCheck.ts';
import { DomainError } from '../../../src/contracts/account/result.ts';

const STATUS = { AUTH_REQUIRED: 401, ORIGIN_DENIED: 403, AI_NOT_CONFIGURED: 503 };

export function createBodyCheckHandler({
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
    const fail = (code, message, retryable, status) =>
      reply({ ok: false, error: { code, message, retryable } }, status);

    if (origin && !allowedOrigins.includes(origin)) {
      return fail('ORIGIN_DENIED', 'Origen no permitido.', false, 403);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return fail('METHOD', 'Método no permitido.', false, 405);

    try {
      if (!base || !publishableKey) {
        throw new DomainError('CONFIGURATION', 'El servicio todavía no está configurado.');
      }
      const token = request.headers.get('authorization') ?? '';
      if (!/^Bearer \S+$/.test(token)) {
        throw new DomainError('AUTH_REQUIRED', 'Inicia sesión para comprobar tu foto.');
      }
      const user = await fetcher(base + '/auth/v1/user', {
        headers: { apikey: publishableKey, Authorization: token },
        signal: AbortSignal.timeout(15000),
      });
      if (!user.ok) {
        throw new DomainError('AUTH_REQUIRED', 'La sesión ha caducado. Vuelve a entrar.');
      }

      const photo = parseBodyCheckRequest(await request.json().catch(() => null));
      const verdict = parseBodyCheckVerdict(await ai.inspect(photo));
      return reply({ ok: true, data: judgeBodyPhoto(verdict) });
    } catch (error) {
      if (error instanceof DomainError) {
        console.error('check-body-photo: ' + error.code, error.message);
        return fail(error.code, error.message, error.retryable, STATUS[error.code] ?? 400);
      }
      console.error(
        'check-body-photo: unexpected error',
        String(error?.message ?? error).slice(0, 300),
      );
      return fail('AI_UNAVAILABLE', 'No hemos podido comprobar la foto.', true, 502);
    }
  };
}
