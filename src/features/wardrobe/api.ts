import { DomainError, parseAsset, parseGarment } from '../../contracts/wardrobe/index.ts';
import type {
  AssetRef,
  GarmentFilter,
  GarmentRef,
  Session,
} from '../../contracts/wardrobe/index.ts';
import type { WardrobeReadPort } from '../../contracts/wardrobe/ports.ts';
import { filterGarments } from './filter.ts';

const COLUMNS =
  'id,user_id,name,image_path,category,colors,seasons,style_tags,tryonable,status,archived,created_at';

export type SupabaseWardrobeOptions = {
  url: string;
  publishableKey: string;
  session: Session;
  fetcher?: typeof fetch;
  timeoutMs?: number;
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

export function createSupabaseWardrobe(options: SupabaseWardrobeOptions): WardrobeReadPort {
  const { session, fetcher = fetch, timeoutMs = 15000 } = options;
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

  async function request(path: string, init: RequestInit = {}): Promise<unknown> {
    let response: Response;
    try {
      response = await fetcher(base + path, {
        ...init,
        headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new DomainError(
        'NETWORK',
        'La conexión está tardando demasiado. Inténtalo de nuevo.',
        true,
      );
    }
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new DomainError('SESSION_EXPIRED', 'Tu sesión ha caducado. Vuelve a iniciar sesión.');
      }
      if (response.status === 404) {
        throw new DomainError('NOT_FOUND', 'No se ha encontrado este recurso.');
      }
      if (response.status === 429) {
        throw new DomainError(
          'RATE_LIMITED',
          'Hay demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
          true,
        );
      }
      throw new DomainError(
        'UNAVAILABLE',
        'No se ha podido cargar tu armario. Inténtalo de nuevo.',
        response.status >= 500,
      );
    }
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

    async getGarment(id: string) {
      if (!id.trim())
        throw new DomainError('INVALID_INPUT', 'Falta el identificador de la prenda.');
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
    },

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
  };
}
