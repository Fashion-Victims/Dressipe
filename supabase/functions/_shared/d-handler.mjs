import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { DomainError, parseAsset, parseSaveLook, object, text } from '../../../src/contracts/lookbook/index.ts';
import { matchByAttributes } from '../../../src/features/inspiration/matching.ts';
import { imageType, importImage } from './d-safe-url.mjs';
import { createAIProvider } from './d-ai.mjs';
import { AnalyzePinError, parseLookPieces } from '../../../src/contracts/lookbook/analyzePin.ts';

const lookRef = (row) => ({ id: row.id, userId: row.user_id, name: row.name, outfitId: row.outfit_id ?? undefined, garmentIds: row.garment_ids, assets: row.assets, imagePaths: row.assets.map((a) => a.path), idempotencyKey: row.idempotency_key, createdAt: row.created_at });
const inspirationRef = (row) => ({ id: row.id, userId: row.user_id, asset: row.asset, pieces: row.pieces, createdAt: row.created_at, mode: 'real' });
export function createDomainHandler({ url, publishableKey, allowedOrigins = /** @type {string[]} */ ([]), ai = createAIProvider({}), fetcher = fetch, imageImporter = importImage }) {
  const base = (url ?? '').replace(/\/$/, '');
  return async (request) => {
    const origin = request.headers.get('origin');
    const headers = { 'Content-Type': 'application/json', Vary: 'Origin', 'Cache-Control': 'no-store' };
    if (origin && allowedOrigins.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'authorization, apikey, content-type, x-client-info';
      headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    }
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    if (origin && !allowedOrigins.includes(origin)) return reply({ ok: false, error: { code: 'ORIGIN_DENIED', message: 'Origen no permitido.', retryable: false } }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply({ ok: false, error: { code: 'METHOD', message: 'Método no permitido.', retryable: false } }, 405);
    try {
      if (!base || !publishableKey) throw new DomainError('CONFIGURATION', 'El servicio todavía no está configurado.');
      const token = request.headers.get('authorization') ?? '';
      if (!/^Bearer \S+$/.test(token)) throw new DomainError('AUTH_REQUIRED', 'Inicia sesión para continuar.');
      async function backend(path, options = {}) {
        const response = await fetcher(base + path, { ...options, headers: { apikey: publishableKey, Authorization: token, 'Content-Type': 'application/json', ...options.headers }, signal: AbortSignal.timeout(15000) });
        if (!response.ok) {
          if ([401,403].includes(response.status)) throw new DomainError('AUTH_REQUIRED', 'La sesión ha caducado o no tienes acceso.');
          const error = await response.json().catch(() => ({}));
          const known = ['IDEMPOTENCY_CONFLICT','INVALID_GARMENTS','INVALID_OUTFIT','WARDROBE_NOT_READY','OUTFITS_NOT_READY','FORBIDDEN_ASSET'].find((c) => String(error.message).includes(c));
          if (known) throw new DomainError(known, known === 'IDEMPOTENCY_CONFLICT' ? 'Este intento de guardado corresponde a otro look.' : 'Una prenda, imagen o módulo todavía no está disponible.');
          throw new DomainError('SERVICE_UNAVAILABLE', 'No se ha podido guardar o recuperar la información.', true);
        }
        return response.status === 204 ? null : response.json();
      }
      const user = await backend('/auth/v1/user');
      const userId = text(user.id, 'sesión');
      if (Number(request.headers.get('content-length') ?? 0) > 6 * 1024 * 1024) throw new DomainError('INVALID_INPUT', 'La imagen es demasiado grande.');
      const reader = request.body?.getReader(); const chunks = []; let size = 0;
      if (!reader) throw new DomainError('INVALID_INPUT', 'Faltan datos.');
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 6 * 1024 * 1024) { await reader.cancel(); throw new DomainError('INVALID_INPUT', 'La imagen es demasiado grande.'); } chunks.push(value); }
      let payload;
      try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { throw new DomainError('INVALID_INPUT', 'Los datos enviados no son válidos.'); }
      const { action, input: rawInput } = object(payload);
      const input = object(rawInput ?? {});
      async function inspiration(id) {
        const rows = await backend('/rest/v1/inspirations?id=eq.' + encodeURIComponent(text(id,'inspiración')) + '&user_id=eq.' + encodeURIComponent(userId));
        if (!rows.length) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta inspiración.');
        return inspirationRef(rows[0]);
      }
      let data;
      if (action === 'analyze') {
        let image;
        if (input.image) {
          const upload = object(input.image);
          const raw = text(upload.base64, 'imagen', 5600000);
          if (!/^[A-Za-z0-9+/]*={0,2}$/.test(raw)) throw new DomainError('INVALID_IMAGE', 'Selecciona una imagen JPG o PNG.');
          const bytes = Buffer.from(raw, 'base64');
          let actualType;
          try { actualType = imageType(bytes); } catch { /* Report malformed bytes as input errors. */ }
          if (!bytes.length || bytes.length > 4194304 || actualType !== upload.mimeType) throw new DomainError('INVALID_IMAGE', 'Selecciona una imagen JPG o PNG de hasta 4 MB.');
          image = { bytes, mimeType: upload.mimeType };
        } else {
          try { image = await imageImporter(text(input.url, 'enlace', 2048)); }
          catch { throw new DomainError('IMPORT_FAILED', 'No podemos obtener una imagen segura de ese enlace. Sube una captura del look.'); }
        }
        const pieces = parseLookPieces(await ai.analyze(image));
        const path = userId + '/' + randomUUID() + (image.mimeType === 'image/png' ? '.png' : '.jpg');
        await backend('/storage/v1/object/inspiration-images/' + path, { method: 'POST', headers: { 'Content-Type': image.mimeType, 'x-upsert': 'false' }, body: image.bytes });
        try {
          const rows = await backend('/rest/v1/inspirations', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ user_id: userId, asset: { bucket: 'inspiration-images', path }, pieces }) });
          data = inspirationRef(rows[0]);
        } catch (e) {
          await backend('/storage/v1/object/inspiration-images', { method: 'DELETE', body: JSON.stringify({ prefixes: [path] }) }).catch(() => undefined);
          throw e;
        }
      } else if (action === 'inspiration') data = await inspiration(input.id);
      else if (action === 'match') {
        const source = await inspiration(input.id);
        const rows = await backend('/rest/v1/garments?user_id=eq.' + encodeURIComponent(userId) + '&status=eq.ready&limit=200');
        const garments = rows.filter((g) => !g.archived && !g.archived_at).map((g) => ({ id: g.id, userId, category: g.category, colors: g.colors ?? [], seasons: g.seasons ?? [], styleTags: g.style_tags ?? [], imagePath: g.image_path, status: 'ready', tryonable: !!g.tryonable }));
        try { data = await ai.match(source, garments); }
        catch { data = matchByAttributes(source, garments, userId); }
      } else if (action === 'save') {
        const parsed = parseSaveLook(input, userId);
        const row = await backend('/rest/v1/rpc/d_save_look', { method: 'POST', body: JSON.stringify({ p_name: parsed.name, p_garment_ids: parsed.garmentIds, p_assets: parsed.assets, p_key: parsed.idempotencyKey, p_outfit_id: parsed.outfitId ?? null }) });
        data = lookRef(Array.isArray(row) ? row[0] : row);
      } else if (action === 'list' || action === 'look') {
        const rows = await backend('/rest/v1/looks?user_id=eq.' + encodeURIComponent(userId) + '&order=created_at.desc' + (action === 'look' ? '&id=eq.' + encodeURIComponent(text(input.id, 'look')) : ''));
        if (action === 'look' && !rows.length) throw new DomainError('NOT_FOUND', 'No se ha encontrado este look.');
        data = action === 'look' ? lookRef(rows[0]) : rows.map(lookRef);
      } else if (action === 'asset') {
        const asset = parseAsset(input, userId);
        const signed = await backend('/storage/v1/object/sign/' + asset.bucket + '/' + asset.path.split('/').map(encodeURIComponent).join('/'), { method: 'POST', body: JSON.stringify({ expiresIn: 120 }) });
        data = base + '/storage/v1' + signed.signedURL;
      } else throw new DomainError('UNKNOWN_ACTION', 'Acción desconocida.');
      return reply({ ok: true, data });
    } catch (error) {
      const known = error instanceof DomainError || error instanceof AnalyzePinError;
      const code = known ? error.code : 'UNAVAILABLE';
      return reply({ ok: false, error: { code, message: known ? error.message : 'El servicio no está disponible. Inténtalo más tarde.', retryable: known ? error.retryable : true } }, ({ AUTH_REQUIRED: 401, NOT_FOUND: 404, UNAVAILABLE: 503, AI_NOT_CONFIGURED: 503, AI_UNAVAILABLE: 502, INVALID_AI_RESPONSE: 502, AI_BUSY: 429 }[code] ?? 400));
    }
  };
}
