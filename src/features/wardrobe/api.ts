import {
  ALLOWED_IMAGE_MIME_TYPES,
  DomainError,
  MAX_GARMENT_IMAGE_BYTES,
  assertImageWithinLimit,
  parseAsset,
  parseCreateGarment,
  parseGarment,
  parseGarmentTags,
  parseUpdateGarmentTags,
} from '../../contracts/wardrobe/index.ts';
import type {
  AssetRef,
  CreateGarmentInput,
  GarmentFilter,
  GarmentRef,
  GarmentTags,
  Session,
  UpdateGarmentTagsInput,
} from '../../contracts/wardrobe/index.ts';
import type { UploadGarmentImageInput, WardrobePort } from '../../contracts/wardrobe/ports.ts';
import { filterGarments } from './filter.ts';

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
      let blob: Blob;
      try {
        blob = await readImage(input.uri);
      } catch {
        throw new DomainError('INVALID_IMAGE', 'No hemos podido leer la imagen. Prueba con otra.');
      }
      if (blob.size > MAX_GARMENT_IMAGE_BYTES) {
        throw new DomainError('IMAGE_TOO_LARGE', 'La imagen supera el límite de 4 MB.');
      }
      const path = session.userId + '/' + input.id + '.jpg';
      const response = await send(
        '/storage/v1/object/garment-images/' + path,
        {
          method: 'POST',
          headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
          body: blob,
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
  };
}
