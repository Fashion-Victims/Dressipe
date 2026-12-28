// US-12.1 (#21) + US-12.2 (#22): `tryon` Edge Function.
//
//   POST /functions/v1/tryon      { outfitId?, garmentIds }  + Idempotency-Key
//     Verifies session, consent, body photo, outfit/garment ownership and tryonable, reserves
//     credits atomically (public.a_start_tryons) and starts one provider job per garment.
//   GET  /functions/v1/tryon?id=  Advances one try-on: polls the provider, copies the result
//     to tryon-images/<user>/<id>.<ext> and updates the row. The app polls every ~2.5 s.
//
// Only this function (service_role) writes `tryons`. Never logs URLs, images or keys.
import { DomainError } from '../../../src/contracts/account/result.ts';
import { hasValidConsent } from '../../../src/contracts/account/profile.ts';
import { canTryOn, parseTryonRequest } from '../../../src/contracts/tryon/index.ts';
import { ProviderError } from './a-tryon-clothsy.mjs';

const STATUS = {
  AUTH_REQUIRED: 401,
  FORBIDDEN_ASSET: 403,
  ORIGIN_DENIED: 403,
  FORBIDDEN: 403,
  DEMO_READONLY: 403,
  CONSENT_REQUIRED: 403,
  NOT_FOUND: 404,
  BODY_PHOTO_REQUIRED: 409,
  GARMENT_NOT_TRYONABLE: 422,
  QUOTA_EXCEEDED: 429,
  CONFIGURATION: 503,
};
const PUBLIC_COLUMNS = [
  'id',
  'user_id',
  'garment_id',
  'outfit_id',
  'status',
  'image_path',
  'error_code',
  'created_at',
  'garment_x',
  'garment_y',
];
/** A private storage path must belong to the user folder and be a plain relative path. */
function ownedPath(path, userId) {
  return (
    typeof path === 'string' &&
    path.startsWith(userId + '/') &&
    path.length > userId.length + 1 &&
    !path.includes('..') &&
    !/[\\%?#]/.test(path) &&
    !/^[a-z][a-z0-9+.-]*:\/\//i.test(path)
  );
}

const PROVIDER_TTL_MS = 24 * 60 * 60 * 1000;
/** A job not started or not finished after this is shown as a retryable timeout. */
export const TRYON_TIMEOUT_MS = 3 * 60 * 1000;
const MAX_RESULT_BYTES = 5 * 1024 * 1024;
/** Generic garment words for Clothsy when the garment has no name. */
const CATEGORY_TITLES = {
  top: 'Top',
  bottom: 'Trousers',
  dress: 'Dress',
  outerwear: 'Jacket',
};

/**
 * Clothsy: the product title "tells the engine what kind of garment it is placing, which
 * improves the fit and placement" (max 120 chars). Use the garment name, else its type.
 */
export function garmentTitle(garment) {
  const name = typeof garment?.name === 'string' ? garment.name.trim() : '';
  return (name || CATEGORY_TITLES[garment?.category] || 'Garment').slice(0, 120);
}

/** Log-safe error label: our own CODE-like messages, otherwise just the error class. */
function safeLabel(error) {
  const message = String(error?.message ?? '');
  return /^[A-Z][A-Z0-9_]{2,40}$/.test(message) ? message : (error?.name ?? 'Error');
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Row → what the app may see. The provider URL is only exposed while our copy is missing. */
export function publicTryon(row) {
  const out = {};
  for (const key of PUBLIC_COLUMNS) out[key] = row[key] ?? null;
  if (row.status === 'ready' && !row.image_path && row.provider_result_url) {
    out.preview_url = row.provider_result_url;
    out.expires_at = row.provider_expires_at;
  }
  return out;
}

/** Base64 without Buffer (works in Deno and Node); chunked to avoid call-stack limits. */
function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function extensionFor(contentType) {
  return contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
}

export function createTryonHandler({
  url,
  publishableKey,
  serviceRoleKey,
  allowedOrigins = [],
  provider,
  /** Optional vision locator (a-tryon-locate-ai.mjs): finds the garment in the result image. */
  locator = null,
  globalCap = 90,
  userCap = 10,
  fetcher = fetch,
  now = () => Date.now(),
}) {
  const base = (url ?? '').replace(/\/$/, '');
  const service = { apikey: serviceRoleKey, Authorization: 'Bearer ' + serviceRoleKey };

  async function rest(path, init = {}) {
    const response = await fetcher(base + path, {
      ...init,
      headers: { ...service, Accept: 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(20000),
    });
    const body = await response.json().catch(() => null);
    return { response, body };
  }

  async function patchRow(id, changes) {
    const { response, body } = await rest('/rest/v1/tryons?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(changes),
    });
    if (!response.ok || !Array.isArray(body) || !body[0]) {
      throw new DomainError('UNAVAILABLE', 'No hemos podido guardar la prueba.', true);
    }
    return body[0];
  }

  async function readObject(bucket, path, ownerId) {
    if (
      !['body-photos', 'garment-images', 'tryon-images'].includes(bucket) ||
      !ownedPath(path, ownerId)
    ) {
      throw new ProviderError('final', 'FORBIDDEN_ASSET', 'FORBIDDEN_ASSET');
    }
    const response = await fetcher(
      base +
        '/storage/v1/object/' +
        bucket +
        '/' +
        path.split('/').map(encodeURIComponent).join('/'),
      { headers: service, signal: AbortSignal.timeout(20000) },
    );
    if (!response.ok) throw new ProviderError('transient', 'PROVIDER_ERROR', 'STORAGE_READ');
    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim();
    return { bytes: new Uint8Array(await response.arrayBuffer()), contentType };
  }

  async function writeObject(bucket, path, bytes, contentType) {
    const response = await fetcher(
      base +
        '/storage/v1/object/' +
        bucket +
        '/' +
        path.split('/').map(encodeURIComponent).join('/'),
      {
        method: 'POST',
        headers: { ...service, 'Content-Type': contentType, 'x-upsert': 'true' },
        body: bytes,
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!response.ok) throw new Error('STORAGE_WRITE_' + response.status);
  }

  /** Upload one of our private images to the provider (free on Clothsy). */
  async function providerImage(bucket, path, ownerId) {
    if (!ownedPath(path, ownerId)) {
      throw new ProviderError('final', 'FORBIDDEN_ASSET', 'FORBIDDEN_ASSET');
    }
    const source = { bucket, path };
    if (!provider.live) return provider.uploadImage({ source });
    const image = await readObject(bucket, path, ownerId);
    return provider.uploadImage({ ...image, source, name: path.split('/').pop() });
  }

  /** Starts the provider job of a pending row; failures update the row, never throw. */
  async function startJob(row, garment, personImageId) {
    try {
      // Body photo once per request, then the garment (uploads are free on Clothsy).
      const person = await personImageId();
      const garmentImageId = await providerImage('garment-images', garment.image_path, row.user_id);
      const { jobId } = await provider.start({
        personImageId: person,
        garmentImageId,
        idempotencyKey: row.id,
        title: garmentTitle(garment),
      });
      return await patchRow(row.id, {
        status: 'processing',
        provider_job_id: jobId,
        started_at: new Date(now()).toISOString(),
      });
    } catch (error) {
      if (error instanceof ProviderError && error.kind !== 'transient') {
        // Provider code or HTTP status only (e.g. HTTP_400, IMAGE_TOO_LARGE): no URLs or images.
        console.error('tryon: start ' + error.kind, error.code, safeLabel(error));
        return patchRow(row.id, {
          status: error.kind === 'rejected' ? 'rejected' : 'error',
          error_code: error.code,
          finished_at: new Date(now()).toISOString(),
        });
      }
      console.error('tryon: start failed', error?.code ?? 'UNEXPECTED', safeLabel(error));
      if (now() - Date.parse(row.created_at) > TRYON_TIMEOUT_MS) {
        return patchRow(row.id, { status: 'error', error_code: 'TIMEOUT' });
      }
      return row; // stays pending: the next poll retries with the same idempotency key
    }
  }

  /**
   * Where the tried garment is in the result image. Best effort: any failure (no locator, no
   * garment, vision error) gives no columns and the client falls back to the category hotspot.
   */
  async function locateColumns(row, image) {
    if (!locator) return {};
    try {
      const garment = (await loadGarments(row.user_id, [row.garment_id])).get(row.garment_id);
      if (!garment) return {};
      const point = await locator.locate({
        imageBase64: toBase64(image.bytes),
        mimeType: image.contentType,
        garment: { name: garment.name ?? '', category: garment.category },
      });
      return point ? { garment_x: point.x, garment_y: point.y } : {};
    } catch (error) {
      console.error('tryon: locate failed', error?.code ?? 'UNEXPECTED', safeLabel(error));
      return {};
    }
  }

  /** Copies the provider result into tryon-images. Returns { path, image } or null. */
  async function copyResult(row, outcome) {
    try {
      let image;
      if (outcome.source) {
        image = await readObject(outcome.source.bucket, outcome.source.path, row.user_id);
      } else {
        const response = await fetcher(outcome.resultUrl, { signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error('RESULT_DOWNLOAD_' + response.status);
        image = {
          bytes: new Uint8Array(await response.arrayBuffer()),
          contentType: (response.headers.get('content-type') ?? 'image/jpeg').split(';')[0].trim(),
        };
      }
      if (!/^image\/(jpeg|png|webp)$/.test(image.contentType)) throw new Error('RESULT_TYPE');
      if (image.bytes.byteLength > MAX_RESULT_BYTES) throw new Error('RESULT_TOO_LARGE');
      const path = row.user_id + '/' + row.id + '.' + extensionFor(image.contentType);
      await writeObject('tryon-images', path, image.bytes, image.contentType);
      return { path, image };
    } catch (error) {
      console.error('tryon: copy failed', safeLabel(error));
      return null;
    }
  }

  async function advance(row) {
    if (row.status === 'ready' && !row.image_path && row.provider_result_url) {
      if (Date.parse(row.provider_expires_at) <= now()) {
        return patchRow(row.id, {
          status: 'error',
          error_code: 'EXPIRED',
          provider_result_url: null,
        });
      }
      const copied = await copyResult(row, { resultUrl: row.provider_result_url });
      if (!copied) return row;
      return patchRow(row.id, {
        image_path: copied.path,
        provider_result_url: null,
        ...(await locateColumns(row, copied.image)),
      });
    }
    if (row.status !== 'processing' || !row.provider_job_id) return row;

    let outcome;
    try {
      outcome = await provider.status(row.provider_job_id, row.started_at);
    } catch (error) {
      if (error instanceof ProviderError && error.kind !== 'transient') {
        return patchRow(row.id, { status: 'error', error_code: error.code });
      }
      outcome = { state: 'pending' };
    }
    if (outcome.state === 'failed') {
      return patchRow(row.id, {
        status: 'rejected',
        error_code: outcome.code,
        finished_at: new Date(now()).toISOString(),
      });
    }
    if (outcome.state === 'pending') {
      if (now() - Date.parse(row.started_at ?? row.created_at) > TRYON_TIMEOUT_MS) {
        return patchRow(row.id, { status: 'error', error_code: 'TIMEOUT' });
      }
      return row;
    }
    const finished = new Date(now()).toISOString();
    const latency = now() - Date.parse(row.started_at ?? row.created_at);
    console.info('tryon: ready', JSON.stringify({ live: row.live, latencyMs: latency }));
    const copied = await copyResult(row, outcome);
    if (copied) {
      return patchRow(row.id, {
        status: 'ready',
        image_path: copied.path,
        finished_at: finished,
        ...(await locateColumns(row, copied.image)),
      });
    }
    if (!outcome.resultUrl) {
      return patchRow(row.id, { status: 'error', error_code: 'PROVIDER_ERROR' });
    }
    return patchRow(row.id, {
      status: 'ready',
      provider_result_url: outcome.resultUrl,
      provider_expires_at: new Date(now() + PROVIDER_TTL_MS).toISOString(),
      finished_at: finished,
    });
  }

  async function loadGarments(userId, ids) {
    const { response, body } = await rest(
      '/rest/v1/garments?select=id,user_id,name,image_path,category,tryonable,status,archived' +
        '&user_id=eq.' +
        encodeURIComponent(userId) +
        '&id=in.(' +
        ids.map(encodeURIComponent).join(',') +
        ')',
    );
    if (!response.ok || !Array.isArray(body)) {
      throw new DomainError('UNAVAILABLE', 'No hemos podido leer tus prendas.', true);
    }
    return new Map(body.map((garment) => [garment.id, garment]));
  }

  async function createTryons(userId, request, key) {
    if (!/^[\x21-\x7e]{8,128}$/.test(key ?? '')) {
      throw new DomainError('INVALID_INPUT', 'Falta la clave de idempotencia.');
    }
    for (const id of [...request.garmentIds, request.outfitId].filter(Boolean)) {
      if (!UUID.test(id)) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
    }

    const profile = await rest(
      '/rest/v1/profiles?select=consent,body_photo_path&user_id=eq.' + encodeURIComponent(userId),
    );
    const me = Array.isArray(profile.body) ? profile.body[0] : null;
    if (!hasValidConsent(me?.consent)) {
      throw new DomainError(
        'CONSENT_REQUIRED',
        'Acepta el consentimiento para usar la prueba virtual.',
      );
    }
    if (!me.body_photo_path) {
      throw new DomainError('BODY_PHOTO_REQUIRED', 'Sube tu foto de cuerpo para probarte la ropa.');
    }

    if (request.outfitId) {
      const { body } = await rest(
        '/rest/v1/outfits?select=id,outfit_items(garment_id)&id=eq.' +
          encodeURIComponent(request.outfitId) +
          '&user_id=eq.' +
          encodeURIComponent(userId),
      );
      const outfit = Array.isArray(body) ? body[0] : null;
      if (!outfit) throw new DomainError('NOT_FOUND', 'No se ha encontrado este outfit.');
      const inOutfit = new Set((outfit.outfit_items ?? []).map((item) => item.garment_id));
      if (request.garmentIds.some((id) => !inOutfit.has(id))) {
        throw new DomainError('INVALID_INPUT', 'Alguna prenda no forma parte de este outfit.');
      }
    }

    const garments = await loadGarments(userId, request.garmentIds);
    for (const id of request.garmentIds) {
      const garment = garments.get(id);
      if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      const view = {
        id,
        userId: garment.user_id,
        imagePath: garment.image_path,
        category: garment.category,
        tryonable: garment.tryonable,
        status: garment.status,
        archived: garment.archived,
      };
      if (!canTryOn(view, userId)) {
        throw new DomainError(
          'GARMENT_NOT_TRYONABLE',
          'Esta prenda no se puede probar virtualmente.',
        );
      }
      if (!ownedPath(garment.image_path, userId)) {
        throw new DomainError('FORBIDDEN_ASSET', 'No se ha podido leer esta prenda.');
      }
    }

    const started = await rest('/rest/v1/rpc/a_start_tryons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_user_id: userId,
        p_idempotency_key: key,
        p_garment_ids: request.garmentIds,
        p_outfit_id: request.outfitId ?? null,
        p_body_photo_path: me.body_photo_path,
        p_live: provider.live,
        p_global_cap: globalCap,
        p_user_cap: userCap,
      }),
    });
    if (!started.response.ok || !Array.isArray(started.body)) {
      const message = String(started.body?.message ?? '');
      if (message.includes('QUOTA_EXCEEDED')) {
        throw new DomainError('QUOTA_EXCEEDED', 'Hemos llegado al límite de pruebas virtuales.');
      }
      if (message.includes('DEMO_READONLY')) {
        throw new DomainError(
          'DEMO_READONLY',
          'La cuenta demo no puede crear pruebas. Crea tu cuenta.',
        );
      }
      throw new DomainError('UNAVAILABLE', 'No hemos podido crear la prueba.', true);
    }

    let personId;
    const personImageId = () =>
      (personId ??= providerImage('body-photos', me.body_photo_path, userId));
    const rows = [];
    for (const row of started.body) {
      rows.push(
        row.status === 'pending' && !row.provider_job_id
          ? await startJob(row, garments.get(row.garment_id), personImageId)
          : row,
      );
    }
    return rows;
  }

  async function pollTryon(userId, id) {
    if (!UUID.test(id ?? ''))
      throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prueba.');
    const { body } = await rest(
      '/rest/v1/tryons?select=*&id=eq.' +
        encodeURIComponent(id) +
        '&user_id=eq.' +
        encodeURIComponent(userId),
    );
    const row = Array.isArray(body) ? body[0] : null;
    if (!row) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prueba.');
    if (row.status === 'pending' && !row.provider_job_id) {
      const garments = await loadGarments(userId, [row.garment_id]);
      const garment = garments.get(row.garment_id);
      if (!garment)
        return patchRow(row.id, { status: 'error', error_code: 'GARMENT_NOT_TRYONABLE' });
      let personId;
      return startJob(
        row,
        garment,
        () => (personId ??= providerImage('body-photos', row.body_photo_path, row.user_id)),
      );
    }
    return advance(row);
  }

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
        'authorization, apikey, content-type, x-client-info, idempotency-key';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    }
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    const fail = (code, message, retryable, status) =>
      reply({ ok: false, error: { code, message, retryable } }, status);

    if (origin && !allowedOrigins.includes(origin)) {
      return fail('ORIGIN_DENIED', 'Origen no permitido.', false, 403);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST' && request.method !== 'GET') {
      return fail('METHOD', 'Método no permitido.', false, 405);
    }

    try {
      if (!base || !publishableKey || !serviceRoleKey || !provider) {
        throw new DomainError('CONFIGURATION', 'El probador todavía no está configurado.');
      }
      const token = request.headers.get('authorization') ?? '';
      if (!/^Bearer \S+$/.test(token)) {
        throw new DomainError('AUTH_REQUIRED', 'Inicia sesión para usar el probador.');
      }
      const userResponse = await fetcher(base + '/auth/v1/user', {
        headers: { apikey: publishableKey, Authorization: token },
        signal: AbortSignal.timeout(15000),
      });
      const user = userResponse.ok ? await userResponse.json().catch(() => null) : null;
      const userId = typeof user?.id === 'string' ? user.id : '';
      if (!userId)
        throw new DomainError('AUTH_REQUIRED', 'La sesión ha caducado. Vuelve a entrar.');

      if (request.method === 'GET') {
        const id = new URL(request.url).searchParams.get('id');
        return reply({ ok: true, tryon: publicTryon(await pollTryon(userId, id)) });
      }
      const input = parseTryonRequest(await request.json().catch(() => null));
      const rows = await createTryons(userId, input, request.headers.get('idempotency-key'));
      return reply({ ok: true, tryons: rows.map(publicTryon) });
    } catch (error) {
      if (error instanceof DomainError) {
        console.error('tryon: ' + error.code);
        return fail(
          error.code,
          error.message,
          error.retryable,
          STATUS[error.code] ?? (error.retryable ? 503 : 400),
        );
      }
      console.error('tryon: unexpected error', safeLabel(error));
      return fail(
        'UNAVAILABLE',
        'El probador no está disponible ahora. Inténtalo de nuevo.',
        true,
        502,
      );
    }
  };
}
