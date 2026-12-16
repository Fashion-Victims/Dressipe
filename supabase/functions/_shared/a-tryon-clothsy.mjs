// US-12.1 (#21): Clothsy virtual try-on provider, plus a mock with the same shape.
// Docs: https://clothsyai.fabricvton.com/docs/api/ · The API key only lives in Edge secrets.
//
// Provider shape used by a-tryon-handler.mjs:
//   live                       true when a call can spend a real credit
//   uploadImage(image)         → provider image id (free; expires after 24 h)
//   start({ personImageId, garmentImageId, idempotencyKey, title }) → { jobId }
//   status(jobId, startedAt)   → { state: 'pending' } | { state: 'success', resultUrl? , source? }
//                               | { state: 'failed', code }
// Errors are ProviderError with kind 'rejected' (bad photo/garment), 'final' (no retry helps)
// or 'transient' (try again later with the same idempotency key).

export const CLOTHSY_BASE_URL = 'https://api.clothsyai.fabricvton.com/api/v1';
const BACKOFF_MS = [1000, 2000, 4000];

export class ProviderError extends Error {
  constructor(kind, code, message) {
    super(message ?? code);
    this.kind = kind;
    this.code = code;
  }
}

const REJECTED = {
  GARMENT_REJECTED: 'GARMENT_REJECTED',
  IMAGE_REJECTED: 'GARMENT_REJECTED',
  UNSUPPORTED_IMAGE: 'GARMENT_REJECTED',
  IMAGE_TOO_LARGE: 'GARMENT_REJECTED',
  PERSON_PHOTO_REJECTED: 'PERSON_PHOTO_REJECTED',
};
const FINAL = {
  INSUFFICIENT_CREDITS: 'QUOTA_EXCEEDED',
  INVALID_API_KEY: 'PROVIDER_ERROR',
  CONSENT_REQUIRED: 'PROVIDER_ERROR',
  MISSING_IDEMPOTENCY_KEY: 'PROVIDER_ERROR',
  INVALID_IMAGE_ID: 'PROVIDER_ERROR',
  INVALID_IMAGE_URL: 'PROVIDER_ERROR',
  IMAGE_DOWNLOAD_FAILED: 'PROVIDER_ERROR',
  NOT_FOUND: 'EXPIRED',
};

/** Maps a Clothsy error response to a ProviderError. Never includes URLs or images. */
export function clothsyError(status, body) {
  // Clothsy docs: { "error": "human text", "code": "PERSON_PHOTO_REJECTED" }. Nested
  // { error: { code } } is still accepted in case a gateway wraps it.
  const flat = body && typeof body === 'object' ? body : {};
  const nested = flat.error && typeof flat.error === 'object' ? flat.error : {};
  const code =
    typeof flat.code === 'string' ? flat.code : typeof nested.code === 'string' ? nested.code : '';
  if (REJECTED[code]) return new ProviderError('rejected', REJECTED[code], code);
  if (FINAL[code]) return new ProviderError('final', FINAL[code], code);
  if (status === 429 || status >= 500) {
    return new ProviderError('transient', 'PROVIDER_ERROR', code || 'HTTP_' + status);
  }
  if (status === 402) return new ProviderError('final', 'QUOTA_EXCEEDED', 'HTTP_402');
  return new ProviderError('final', 'PROVIDER_ERROR', code || 'HTTP_' + status);
}

/** Clothsy reads "failed" jobs' message; anything mentioning the person is a photo problem. */
function failedCode(message) {
  return /person|body|human|pose/i.test(String(message ?? ''))
    ? 'PERSON_PHOTO_REJECTED'
    : 'GARMENT_REJECTED';
}

export function createClothsyProvider({
  apiKey,
  baseUrl = CLOTHSY_BASE_URL,
  fetcher = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  timeoutMs = 20000,
}) {
  const base = baseUrl.replace(/\/$/, '');

  /** Retries 429/5xx/network errors with the same request (and idempotency key). */
  async function call(path, init) {
    if (!apiKey) throw new ProviderError('final', 'PROVIDER_ERROR', 'CLOTHSY_NOT_CONFIGURED');
    let last;
    for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt += 1) {
      let response;
      try {
        response = await fetcher(base + path, {
          ...init,
          headers: { Authorization: 'Bearer ' + apiKey, ...(init.headers ?? {}) },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        last = new ProviderError('transient', 'PROVIDER_ERROR', 'NETWORK');
      }
      if (response) {
        const body = await response.json().catch(() => null);
        if (response.ok) return body ?? {};
        last = clothsyError(response.status, body);
        if (last.kind !== 'transient') throw last;
        const retryAfter = Number(response.headers.get('retry-after'));
        if (attempt < BACKOFF_MS.length && Number.isFinite(retryAfter) && retryAfter > 0) {
          await sleep(Math.min(retryAfter * 1000, 4000));
          continue;
        }
      }
      if (attempt < BACKOFF_MS.length) await sleep(BACKOFF_MS[attempt]);
    }
    throw last;
  }

  return {
    live: true,

    async uploadImage({ bytes, contentType, name }) {
      if (!['image/jpeg', 'image/png'].includes(contentType)) {
        throw new ProviderError('rejected', 'GARMENT_REJECTED', 'UNSUPPORTED_IMAGE');
      }
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: contentType }), name);
      const body = await call('/images', { method: 'POST', body: form });
      if (typeof body.id !== 'string') {
        throw new ProviderError('transient', 'PROVIDER_ERROR', 'BAD_UPLOAD_RESPONSE');
      }
      return body.id;
    },

    async start({ personImageId, garmentImageId, idempotencyKey, title }) {
      const body = await call('/tryons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          personImageId,
          garmentImageId,
          consent: true,
          ...(title ? { title: String(title).slice(0, 120) } : {}),
        }),
      });
      if (typeof body.id !== 'string') {
        throw new ProviderError('transient', 'PROVIDER_ERROR', 'BAD_START_RESPONSE');
      }
      return { jobId: body.id };
    },

    async status(jobId) {
      const body = await call('/tryons/' + encodeURIComponent(jobId), { method: 'GET' });
      if (body.status === 'success' && typeof body.resultUrl === 'string') {
        return { state: 'success', resultUrl: body.resultUrl };
      }
      if (body.status === 'failed') return { state: 'failed', code: failedCode(body.message) };
      return { state: 'pending' };
    },
  };
}

/**
 * Mock provider: zero network, zero credits. Finishes `delayMs` after the job starts and
 * "dresses" the person by returning the body photo itself as the result image.
 * Garments whose image path contains "reject" end as GARMENT_REJECTED (to test the UI).
 */
export function createMockTryonProvider({ delayMs = 4000, now = () => Date.now() } = {}) {
  const uploads = new Map();
  let counter = 0;
  return {
    live: false,
    async uploadImage({ source }) {
      counter += 1;
      const id = 'mock_img_' + counter;
      uploads.set(id, source);
      return id;
    },
    async start({ personImageId, garmentImageId, idempotencyKey }) {
      const person = uploads.get(personImageId);
      const garment = uploads.get(garmentImageId);
      const reject = garment?.path?.includes('reject') ? '.reject' : '';
      return {
        jobId: 'mock_' + idempotencyKey + reject + '|' + encodeURIComponent(JSON.stringify(person)),
      };
    },
    async status(jobId, startedAt) {
      if (now() - Date.parse(startedAt ?? '') < delayMs) return { state: 'pending' };
      const [head, encoded] = jobId.split('|');
      if (head.endsWith('.reject')) return { state: 'failed', code: 'GARMENT_REJECTED' };
      return { state: 'success', source: JSON.parse(decodeURIComponent(encoded ?? 'null')) };
    },
  };
}
