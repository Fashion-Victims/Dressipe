import {
  ALLOWED_IMAGE_MIME_TYPES,
  DomainError,
  MAX_GARMENT_IMAGE_BYTES,
  assertImageWithinLimit,
  parseAsset,
  parseCreateGarment,
  parseGarment,
  parseGarmentTags,
  parseUpdateGarment,
  parseUpdateGarmentTags,
} from '../../contracts/wardrobe/index.ts';
import type {
  AssetRef,
  CreateGarmentInput,
  GarmentFilter,
  GarmentRef,
  GarmentTags,
  GarmentUsage,
  OutfitRef,
  Session,
  UpdateGarmentInput,
  UpdateGarmentTagsInput,
} from '../../contracts/wardrobe/index.ts';
import type { UploadGarmentImageInput, WardrobePort } from '../../contracts/wardrobe/ports.ts';
import { filterGarments } from './filter.ts';
import { base64ToBytes, looksLikeJpeg } from './imagePlan.ts';

const COLUMNS =
  'id,user_id,name,image_path,category,colors,seasons,style_tags,tryonable,status,archived,created_at';

export type SupabaseWardrobeOptions = {
  url: string;
  publishableKey: string;
  session: Session;
  fetcher?: typeof fetch;
  readImage?: (uri: string) => Promise<Blob>;
  timeoutMs?: number;
  uploadTimeoutMs?: number;
};

function ensureHttps(base: string): string {
  const trimmed = base.replace(/\/$/, '');
  if (!/^https:\/\//.test(trimmed) && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(trimmed)) {
    throw new DomainError('CONFIGURATION', 'La conexión con Supabase requiere HTTPS.');
  }
  return trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function mapGarmentRow(row: unknown, userId: string): GarmentRef {
  if (!isRecord(row))
    throw new DomainError('INVALID_DATA', 'La respuesta del armario no es válida.');
  return parseGarment(
    {
      id: row.id,
      userId: row.user_id,
      name: row.name ?? undefined,
      imagePath: row.image_path,
      category: row.category,
      colors: row.colors ?? [],
      seasons: row.seasons ?? [],
      styleTags: row.style_tags ?? [],
      tryonable: row.tryonable,
      status: row.status,
      archived: row.archived === true,
      createdAt: row.created_at ?? undefined,
      asset: isRecord(row.asset) ? row.asset : { bucket: 'garment-images', path: row.image_path },
    },
    userId,
  );
}

export function mapOutfitRow(row: unknown): OutfitRef {
  if (!isRecord(row) || typeof row.id !== 'string' || typeof row.user_id !== 'string') {
    throw new DomainError('INVALID_DATA', 'La respuesta de outfits no es válida.');
  }
  const fromColumn = Array.isArray(row.garment_ids)
    ? row.garment_ids.filter((value): value is string => typeof value === 'string')
    : [];
  const fromItems = Array.isArray(row.outfit_items)
    ? row.outfit_items
        .map((item) =>
          isRecord(item) && typeof item.garment_id === 'string' ? item.garment_id : null,
        )
        .filter((value): value is string => Boolean(value))
    : [];
  const garmentIds = fromColumn.length > 0 ? fromColumn : fromItems;
  const outfit: OutfitRef = { id: row.id, userId: row.user_id, garmentIds };
  if (typeof row.occasion === 'string') outfit.occasion = row.occasion;
  if (typeof row.explanation === 'string') outfit.explanation = row.explanation;
  if (typeof row.worn_count === 'number') outfit.wornCount = row.worn_count;
  return outfit;
}

function statusError(status: number): DomainError {
  if (status === 401 || status === 403) {
    return new DomainError('SESSION_EXPIRED', 'Tu sesión ha caducado. Vuelve a iniciar sesión.');
  }
  if (status === 404) {
    return new DomainError('NOT_FOUND', 'No se ha encontrado este recurso.');
  }
  if (status === 413) {
    return new DomainError('IMAGE_TOO_LARGE', 'La imagen supera el límite de 4 MB.');
  }
  if (status === 415) {
    return new DomainError('INVALID_IMAGE', 'El formato de la imagen no es válido.');
  }
  if (status === 429) {
    return new DomainError(
      'RATE_LIMITED',
      'Hay demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
      true,
    );
  }
  return new DomainError(
    'UNAVAILABLE',
    'No se ha podido completar la operación. Inténtalo de nuevo.',
    status >= 500,
  );
}

export function createSupabaseWardrobe(options: SupabaseWardrobeOptions): WardrobePort {
  const { session, fetcher = fetch, timeoutMs = 15000, uploadTimeoutMs = 60000 } = options;
  const readImage = options.readImage ?? (async (uri: string) => (await fetch(uri)).blob());
  const base = ensureHttps(options.url);
  if (!options.publishableKey.trim()) {
    throw new DomainError('CONFIGURATION', 'Falta la clave pública de Supabase.');
  }
  if (!session.accessToken.trim() || !session.userId.trim()) {
    throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para abrir tu armario.');
  }

  const headers = {
    apikey: options.publishableKey,
    Authorization: 'Bearer ' + session.accessToken,
    Accept: 'application/json',
  };

  async function send(
    path: string,
    init: RequestInit = {},
    timeout: number = timeoutMs,
  ): Promise<Response> {
    try {
      return await fetcher(base + path, {
        ...init,
        headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new DomainError(
        'NETWORK',
        'La conexión está tardando demasiado. Inténtalo de nuevo.',
        true,
      );
    }
  }

  async function request(path: string, init: RequestInit = {}): Promise<unknown> {
    const response = await send(path, init);
    if (!response.ok) throw statusError(response.status);
    return response.json().catch(() => null);
  }

  function toGarments(value: unknown): GarmentRef[] {
    if (!Array.isArray(value)) {
      throw new DomainError('INVALID_DATA', 'La respuesta del armario no es válida.');
    }
    const garments: GarmentRef[] = [];
    for (const row of value) {
      try {
        garments.push(mapGarmentRow(row, session.userId));
      } catch {
        continue;
      }
    }
    return garments;
  }

  async function getGarmentById(id: string): Promise<GarmentRef> {
    if (!id.trim()) throw new DomainError('INVALID_INPUT', 'Falta el identificador de la prenda.');
    const query =
      '/rest/v1/garments?select=' +
      COLUMNS +
      '&id=eq.' +
      encodeURIComponent(id) +
      '&user_id=eq.' +
      encodeURIComponent(session.userId) +
      '&limit=1';
    const rows = toGarments(await request(query, { method: 'GET' }));
    if (rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
    }
    return rows[0];
  }

  async function getGarmentUsage(garmentId: string): Promise<GarmentUsage> {
    if (!garmentId.trim())
      throw new DomainError('INVALID_INPUT', 'Falta el identificador de la prenda.');
    const items = await request(
      '/rest/v1/wear_event_items?select=event_id,wear_events!inner(id,outfit_id,occurred_at,user_id)&garment_id=eq.' +
        encodeURIComponent(garmentId) +
        '&wear_events.user_id=eq.' +
        encodeURIComponent(session.userId),
      { method: 'GET' },
    );
    if (!Array.isArray(items)) {
      throw new DomainError('INVALID_DATA', 'La respuesta del historial no es válida.');
    }
    const events = new Map<string, { outfitId: string; occurredAt: string }>();
    for (const item of items) {
      if (!isRecord(item) || !isRecord(item.wear_events)) continue;
      const event = item.wear_events;
      if (typeof event.id !== 'string' || typeof event.occurred_at !== 'string') continue;
      if (typeof event.outfit_id !== 'string') continue;
      events.set(event.id, { outfitId: event.outfit_id, occurredAt: event.occurred_at });
    }
    const occurrences = [...events.values()];
    const dates = occurrences.map((event) => event.occurredAt).sort();
    const outfitIds = [...new Set(occurrences.map((event) => event.outfitId))];

    let outfits: OutfitRef[] = [];
    if (outfitIds.length > 0) {
      const raw = await request(
        '/rest/v1/outfits?select=id,user_id,occasion,explanation,outfit_items(garment_id)&user_id=eq.' +
          encodeURIComponent(session.userId),
        { method: 'GET' },
      );
      const all = Array.isArray(raw) ? raw.map(mapOutfitRow) : [];
      outfits = outfitIds
        .map((id) => all.find((outfit) => outfit.id === id))
        .filter((outfit): outfit is OutfitRef => Boolean(outfit));
    }

    const usage: GarmentUsage = {
      wornCount: occurrences.length,
      outfits,
    };
    if (dates.length > 0) usage.lastWornAt = dates[dates.length - 1];
    return usage;
  }

  return {
    async listGarments(filter?: GarmentFilter) {
      const query =
        '/rest/v1/garments?select=' +
        COLUMNS +
        '&user_id=eq.' +
        encodeURIComponent(session.userId) +
        '&order=created_at.desc';
      const rows = toGarments(await request(query, { method: 'GET' }));
      return filterGarments(rows, filter ?? {});
    },

    getGarment: getGarmentById,

    async resolveAsset(asset: AssetRef) {
      const safe = parseAsset(asset, session.userId);
      const body = await request('/storage/v1/object/sign/' + safe.bucket + '/' + safe.path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: 3600 }),
      });
      const signed = isRecord(body) && typeof body.signedURL === 'string' ? body.signedURL : '';
      if (!signed) {
        throw new DomainError('INVALID_DATA', 'No se ha podido preparar la imagen.', true);
      }
      return /^https?:\/\//.test(signed) ? signed : base + '/storage/v1' + signed;
    },

    async uploadGarmentImage(input: UploadGarmentImageInput) {
      if (!input.id.trim()) throw new DomainError('INVALID_INPUT', 'Falta la prenda a subir.');
      assertImageWithinLimit(input.size);
      if (
        !ALLOWED_IMAGE_MIME_TYPES.includes(
          input.mimeType.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
        )
      ) {
        throw new DomainError('INVALID_IMAGE', 'El formato de la imagen no es válido.');
      }
      const unreadable = () =>
        new DomainError('INVALID_IMAGE', 'No hemos podido leer la imagen. Prueba con otra.');
      // Expo Go: upload the bytes the image processing already has. Re-reading the file URI
      // with fetch can return a «File not found» text body that would be stored as the photo.
      let body: Blob | ArrayBuffer;
      let bytes: number;
      if (input.base64) {
        let decoded: Uint8Array;
        try {
          decoded = base64ToBytes(input.base64);
        } catch {
          throw unreadable();
        }
        if (!looksLikeJpeg(decoded)) throw unreadable();
        body = decoded.buffer.slice(
          decoded.byteOffset,
          decoded.byteOffset + decoded.byteLength,
        ) as ArrayBuffer;
        bytes = decoded.byteLength;
      } else {
        let blob: Blob;
        try {
          blob = await readImage(input.uri);
        } catch {
          throw unreadable();
        }
        // Never store an empty file or an error page as a garment photo.
        if (blob.size === 0 || (blob.type !== '' && !blob.type.startsWith('image/'))) {
          throw unreadable();
        }
        body = blob;
        bytes = blob.size;
      }
      if (bytes > MAX_GARMENT_IMAGE_BYTES) {
        throw new DomainError('IMAGE_TOO_LARGE', 'La imagen supera el límite de 4 MB.');
      }
      const path = session.userId + '/' + input.id + '.jpg';
      const response = await send(
        '/storage/v1/object/garment-images/' + path,
        {
          method: 'POST',
          headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
          body,
        },
        uploadTimeoutMs,
      );
      if (!response.ok) throw statusError(response.status);
      return { bucket: 'garment-images', path };
    },

    async createGarment(input: CreateGarmentInput) {
      const parsed = parseCreateGarment(input, session.userId);
      const row = {
        id: parsed.id,
        user_id: parsed.userId,
        name: parsed.name ?? null,
        image_path: parsed.asset.path,
        category: parsed.category,
        colors: parsed.colors ?? [],
        seasons: parsed.seasons ?? [],
        style_tags: parsed.styleTags ?? [],
        tryonable: parsed.tryonable ?? false,
        status: 'pending',
      };
      const response = await send('/rest/v1/garments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      if (response.status === 409) {
        return getGarmentById(parsed.id);
      }
      if (!response.ok) throw statusError(response.status);
      const body = await response.json().catch(() => null);
      const created = Array.isArray(body) ? body[0] : body;
      return mapGarmentRow(created, session.userId);
    },

    async tagGarment(id: string) {
      if (!id.trim()) throw new DomainError('INVALID_INPUT', 'Falta la prenda a etiquetar.');
      const response = await send(
        '/functions/v1/tag-garment',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ garmentId: id }),
        },
        40000,
      );
      if (!response.ok) throw statusError(response.status);
      const body = await response.json().catch(() => null);
      if (!isRecord(body) || body.ok !== true) {
        const error = isRecord(body) && isRecord(body.error) ? body.error : null;
        throw new DomainError(
          typeof error?.code === 'string' ? error.code : 'UNAVAILABLE',
          typeof error?.message === 'string'
            ? error.message
            : 'No hemos podido etiquetar la prenda.',
          error?.retryable === true,
        );
      }
      return parseGarmentTags(body.data) as GarmentTags;
    },

    async updateGarment(input: UpdateGarmentInput) {
      const parsed = parseUpdateGarment(input, session.userId);
      const patch: Record<string, unknown> = {};
      if (parsed.name !== undefined) patch.name = parsed.name;
      if (parsed.category !== undefined) patch.category = parsed.category;
      if (parsed.colors !== undefined) patch.colors = parsed.colors;
      if (parsed.seasons !== undefined) patch.seasons = parsed.seasons;
      if (parsed.styleTags !== undefined) patch.style_tags = parsed.styleTags;
      if (parsed.tryonable !== undefined) patch.tryonable = parsed.tryonable;
      if (parsed.status !== undefined) patch.status = parsed.status;
      if (parsed.archived !== undefined) patch.archived = parsed.archived;
      const response = await send(
        '/rest/v1/garments?id=eq.' +
          encodeURIComponent(parsed.id) +
          '&user_id=eq.' +
          encodeURIComponent(parsed.userId),
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        },
      );
      if (!response.ok) throw statusError(response.status);
      const body = await response.json().catch(() => null);
      const row = Array.isArray(body) ? body[0] : body;
      if (!row) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return mapGarmentRow(row, session.userId);
    },

    async updateGarmentTags(input: UpdateGarmentTagsInput) {
      const parsed = parseUpdateGarmentTags(input, session.userId);
      const response = await send(
        '/rest/v1/garments?id=eq.' +
          encodeURIComponent(parsed.id) +
          '&user_id=eq.' +
          encodeURIComponent(parsed.userId),
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({
            category: parsed.tags.category,
            colors: parsed.tags.colors,
            seasons: parsed.tags.seasons,
            style_tags: parsed.tags.styleTags,
            tryonable: parsed.tags.tryonable,
            status: 'ready',
          }),
        },
      );
      if (!response.ok) throw statusError(response.status);
      const body = await response.json().catch(() => null);
      const row = Array.isArray(body) ? body[0] : body;
      if (!row) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return mapGarmentRow(row, session.userId);
    },

    getGarmentUsage,
    listOutfitsByGarment: async (garmentId: string) => (await getGarmentUsage(garmentId)).outfits,

    async archiveGarment(id: string) {
      if (!id.trim()) throw new DomainError('INVALID_INPUT', 'Falta la prenda a archivar.');
      const response = await send(
        '/rest/v1/garments?id=eq.' +
          encodeURIComponent(id) +
          '&user_id=eq.' +
          encodeURIComponent(session.userId),
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
          body: JSON.stringify({ archived: true }),
        },
      );
      if (!response.ok) throw statusError(response.status);
      const body = await response.json().catch(() => null);
      const row = Array.isArray(body) ? body[0] : body;
      if (!row) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
      return mapGarmentRow(row, session.userId);
    },

    async deleteGarment(id: string) {
      if (!id.trim()) throw new DomainError('INVALID_INPUT', 'Falta la prenda a eliminar.');
      const garment = await getGarmentById(id);
      try {
        await send('/storage/v1/object/garment-images/' + garment.imagePath, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: [garment.imagePath] }),
        });
      } catch {
        // The row must still be removable if the private object was already gone.
      }
      const response = await send(
        '/rest/v1/garments?id=eq.' +
          encodeURIComponent(id) +
          '&user_id=eq.' +
          encodeURIComponent(session.userId),
        { method: 'DELETE', headers: { Prefer: 'return=minimal' } },
      );
      if (!response.ok && response.status !== 404) throw statusError(response.status);
    },
  };
}
