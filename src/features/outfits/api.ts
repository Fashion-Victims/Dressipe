import {
  DomainError,
  isGarmentAvailable,
  parseGarmentForOutfit,
  parseMarkOutfitWornRequest,
  parseOutfitDraft,
  parseOutfitRef,
  parseReplaceGarmentRequest,
  parseSuggestOutfitsRequest,
  parseWearEvent,
  unwrap,
} from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  MarkedWear,
  OutfitRef,
  ReplaceGarmentRequest,
  SuggestOutfitsRequest,
  WearEvent,
} from '../../contracts/outfits/index.ts';
import type {
  GarmentCatalogPort,
  OutfitsPort,
  SessionSource,
} from '../../contracts/outfits/ports.ts';
import { isRecord } from '../../contracts/weather/index.ts';
import type { WeatherPort } from '../../contracts/weather/ports.ts';
import { createOutfitsHttp } from './http.ts';
import type { OutfitsHttpConfig } from './http.ts';
import { suggestOutfits as buildSuggestions } from './suggest.ts';

const OUTFIT_COLUMNS = 'id,user_id,occasion,explanation,worn_count';
const GARMENT_COLUMNS =
  'id,user_id,image_path,category,colors,seasons,style_tags,tryonable,status,archived';

export type SupabaseOutfitsOptions = OutfitsHttpConfig & {
  session: SessionSource;
  /** Optional B adapter. Without it C reads the public schema through RLS. */
  garments?: GarmentCatalogPort;
  weather?: WeatherPort;
  newId?: () => string;
};

function randomId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    'outfit-' + Date.now() + '-' + Math.random().toString(36).slice(2)
  );
}

function enc(value: string): string {
  return encodeURIComponent(value);
}

function mapGarmentRow(row: unknown, userId: string): GarmentRef {
  if (!isRecord(row)) {
    throw new DomainError('INVALID_DATA', 'Los datos de la prenda no son válidos.');
  }
  return parseGarmentForOutfit(
    {
      id: row.id,
      userId: row.user_id,
      imagePath: row.image_path ?? undefined,
      category: row.category,
      colors: row.colors ?? [],
      seasons: row.seasons ?? [],
      styleTags: row.style_tags ?? [],
      tryonable: row.tryonable,
      status: row.status,
      archived: row.archived === true,
    },
    userId,
  );
}

function mapOutfitRow(row: unknown, userId: string, garmentIds: string[]): OutfitRef {
  if (!isRecord(row)) {
    throw new DomainError('INVALID_DATA', 'Los datos del outfit no son válidos.');
  }
  return parseOutfitRef(
    {
      id: row.id,
      userId: row.user_id,
      garmentIds,
      occasion: row.occasion ?? 'Sin ocasión',
      explanation: row.explanation ?? '',
      wornCount: row.worn_count ?? 0,
    },
    userId,
  );
}

/**
 * Adaptador real de C: PostgREST para outfits/outfit_items y RPC idempotente para
 * el uso. Las operaciones de varias filas no son transaccionales; se compensan y
 * se documenta la limitación. RLS y Auth se verifican en el servidor (#83).
 */
export function createSupabaseOutfits(options: SupabaseOutfitsOptions): OutfitsPort {
  const http = createOutfitsHttp(options);
  const newId = options.newId ?? randomId;

  async function requireSession(): Promise<{ userId: string; accessToken: string }> {
    const session = await options.session();
    if (!session?.accessToken) {
      throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para continuar.');
    }
    return { userId: session.userId, accessToken: session.accessToken };
  }

  async function fetchOutfitRows(filter: string, token: string): Promise<unknown[]> {
    const { body } = await http.request(
      '/rest/v1/outfits?select=' + OUTFIT_COLUMNS + '&' + filter + '&order=created_at.desc',
      { token },
    );
    if (!Array.isArray(body)) {
      throw new DomainError('INVALID_DATA', 'La respuesta de outfits no es válida.');
    }
    return body;
  }

  async function loadItems(ids: string[], token: string): Promise<Map<string, string[]>> {
    const items = new Map<string, string[]>();
    if (ids.length === 0) return items;
    const filter =
      ids.length === 1
        ? 'outfit_id=eq.' + enc(ids[0])
        : 'outfit_id=in.(' + ids.map(enc).join(',') + ')';
    const { body } = await http.request(
      '/rest/v1/outfit_items?select=outfit_id,garment_id&' + filter,
      { token },
    );
    if (!Array.isArray(body)) {
      throw new DomainError('INVALID_DATA', 'La respuesta de prendas del outfit no es válida.');
    }
    for (const row of body) {
      if (!isRecord(row) || typeof row.outfit_id !== 'string' || typeof row.garment_id !== 'string') {
        continue;
      }
      const list = items.get(row.outfit_id) ?? [];
      list.push(row.garment_id);
      items.set(row.outfit_id, list);
    }
    return items;
  }

  async function loadOutfit(id: string, userId: string, token: string): Promise<OutfitRef> {
    const rows = await fetchOutfitRows(
      'id=eq.' + enc(id) + '&user_id=eq.' + enc(userId) + '&limit=1',
      token,
    );
    if (rows.length === 0) {
      throw new DomainError('NOT_FOUND', 'No se ha encontrado este outfit.');
    }
    const items = await loadItems([id], token);
    return mapOutfitRow(rows[0], userId, items.get(id) ?? []);
  }

  async function mapOutfits(rows: unknown[], userId: string, token: string) {
    const ids = rows
      .filter(isRecord)
      .map((row) => row.id)
      .filter((id): id is string => typeof id === 'string');
    const items = await loadItems(ids, token);
    return rows.map((row) => {
      const id = isRecord(row) && typeof row.id === 'string' ? row.id : '';
      return mapOutfitRow(row, userId, items.get(id) ?? []);
    });
  }

  async function fetchGarments(userId: string, token: string): Promise<GarmentRef[]> {
    if (options.garments) {
      const garments = unwrap(await options.garments.listGarments());
      return garments.filter((garment) => garment.userId === userId && isGarmentAvailable(garment));
    }
    const { body } = await http.request(
      '/rest/v1/garments?select=' +
        GARMENT_COLUMNS +
        '&user_id=eq.' +
        enc(userId) +
        '&status=eq.ready&archived=eq.false',
      { token },
    );
    if (!Array.isArray(body)) {
      throw new DomainError('INVALID_DATA', 'La respuesta del armario no es válida.');
    }
    return body.map((row) => mapGarmentRow(row, userId));
  }

  async function verifyGarments(ids: string[], userId: string, token: string): Promise<void> {
    if (options.garments) {
      for (const id of ids) {
        const garment = unwrap(await options.garments.getGarment(id));
        if (garment.userId !== userId) {
          throw new DomainError('FORBIDDEN', 'Esta prenda no es tuya.');
        }
        if (!isGarmentAvailable(garment)) {
          throw new DomainError('INVALID_GARMENTS', 'Esta prenda ya no está disponible.');
        }
      }
      return;
    }
    const filter =
      ids.length === 1
        ? 'id=eq.' + enc(ids[0])
        : 'id=in.(' + ids.map(enc).join(',') + ')';
    const { body } = await http.request(
      '/rest/v1/garments?select=' + GARMENT_COLUMNS + '&' + filter + '&user_id=eq.' + enc(userId),
      { token },
    );
    if (!Array.isArray(body)) {
      throw new DomainError('INVALID_DATA', 'La respuesta del armario no es válida.');
    }
    const byId = new Map<string, GarmentRef>();
    for (const row of body) {
      const garment = mapGarmentRow(row, userId);
      byId.set(garment.id, garment);
    }
    for (const id of ids) {
      const garment = byId.get(id);
      if (!garment || !isGarmentAvailable(garment)) {
        throw new DomainError('INVALID_GARMENTS', 'Alguna prenda ya no está disponible.');
      }
    }
  }

  return {
    async suggestOutfits(request: SuggestOutfitsRequest) {
      const session = await requireSession();
      const parsed = parseSuggestOutfitsRequest(request);
      const garments = await fetchGarments(session.userId, session.accessToken);
      let weather;
      if (parsed.city && options.weather) {
        try {
          weather = await options.weather.getWeather(parsed.city);
        } catch {
          // Sin clima: la propuesta sigue siendo válida y lo indica en el texto.
          weather = undefined;
        }
      }
      return buildSuggestions({
        garments,
        occasion: parsed.occasion,
        weather,
        limit: parsed.limit,
      });
    },

    async getOutfit(id) {
      const session = await requireSession();
      if (typeof id !== 'string' || id.trim() === '') {
        throw new DomainError('INVALID_INPUT', 'Falta el identificador del outfit.');
      }
      return loadOutfit(id.trim(), session.userId, session.accessToken);
    },

    async saveOutfit(draft) {
      const session = await requireSession();
      const parsed = parseOutfitDraft(draft);
      await verifyGarments(parsed.garmentIds, session.userId, session.accessToken);
      const id = newId();
      const { body } = await http.request('/rest/v1/outfits', {
        method: 'POST',
        token: session.accessToken,
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({
          id,
          user_id: session.userId,
          occasion: parsed.occasion,
          explanation: parsed.explanation ?? '',
        }),
      });
      if (!Array.isArray(body) || body.length === 0) {
        throw new DomainError('INVALID_DATA', 'La respuesta al guardar el outfit no es válida.');
      }
      try {
        await http.request('/rest/v1/outfit_items', {
          method: 'POST',
          token: session.accessToken,
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify(
            parsed.garmentIds.map((garmentId) => ({ outfit_id: id, garment_id: garmentId })),
          ),
        });
      } catch (error) {
        // Compensación: si fallan las prendas, no dejamos un outfit vacío.
        await http
          .request('/rest/v1/outfits?id=eq.' + enc(id), {
            method: 'DELETE',
            token: session.accessToken,
            headers: { Prefer: 'return=minimal' },
          })
          .catch(() => undefined);
        throw error;
      }
      return mapOutfitRow(body[0], session.userId, parsed.garmentIds);
    },

    async replaceGarment(request: ReplaceGarmentRequest) {
      const session = await requireSession();
      const parsed = parseReplaceGarmentRequest(request);
      const outfit = await loadOutfit(parsed.outfitId, session.userId, session.accessToken);
      if (!outfit.garmentIds.includes(parsed.fromGarmentId)) {
        throw new DomainError('INVALID_INPUT', 'Esa prenda no forma parte del outfit.');
      }
      if (outfit.garmentIds.includes(parsed.toGarmentId)) {
        throw new DomainError('INVALID_INPUT', 'Esa prenda ya está en el outfit.');
      }
      await verifyGarments([parsed.toGarmentId], session.userId, session.accessToken);
      await http.request(
        '/rest/v1/outfit_items?outfit_id=eq.' +
          enc(parsed.outfitId) +
          '&garment_id=eq.' +
          enc(parsed.fromGarmentId),
        {
          method: 'DELETE',
          token: session.accessToken,
          headers: { Prefer: 'return=minimal' },
        },
      );
      try {
        await http.request('/rest/v1/outfit_items', {
          method: 'POST',
          token: session.accessToken,
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify([
            { outfit_id: parsed.outfitId, garment_id: parsed.toGarmentId },
          ]),
        });
      } catch (error) {
        await http
          .request('/rest/v1/outfit_items', {
            method: 'POST',
            token: session.accessToken,
            headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify([
              { outfit_id: parsed.outfitId, garment_id: parsed.fromGarmentId },
            ]),
          })
          .catch(() => undefined);
        throw error;
      }
      return loadOutfit(parsed.outfitId, session.userId, session.accessToken);
    },

    async listOutfitsByGarment(garmentId) {
      const session = await requireSession();
      if (typeof garmentId !== 'string' || garmentId.trim() === '') {
        throw new DomainError('INVALID_INPUT', 'Falta el identificador de la prenda.');
      }
      const { body } = await http.request(
        '/rest/v1/outfit_items?select=outfit_id&garment_id=eq.' + enc(garmentId.trim()),
        { token: session.accessToken },
      );
      if (!Array.isArray(body)) {
        throw new DomainError('INVALID_DATA', 'La respuesta de outfits no es válida.');
      }
      const ids = [
        ...new Set(
          body
            .filter(isRecord)
            .map((row) => row.outfit_id)
            .filter((id): id is string => typeof id === 'string'),
        ),
      ];
      if (ids.length === 0) return [];
      const rows = await fetchOutfitRows(
        'id=in.(' + ids.map(enc).join(',') + ')&user_id=eq.' + enc(session.userId),
        session.accessToken,
      );
      return mapOutfits(rows, session.userId, session.accessToken);
    },

    async markOutfitWorn(request) {
      const session = await requireSession();
      const parsed = parseMarkOutfitWornRequest(request);
      const { body } = await http.request('/rest/v1/rpc/c_mark_outfit_worn', {
        method: 'POST',
        token: session.accessToken,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_outfit_id: parsed.outfitId, p_key: parsed.idempotencyKey }),
      });
      if (!isRecord(body)) {
        throw new DomainError('INVALID_DATA', 'La respuesta del registro de uso no es válida.');
      }
      const eventId = body.event_id;
      const outfitId = body.outfit_id;
      if (typeof eventId !== 'string' || typeof outfitId !== 'string') {
        throw new DomainError('INVALID_DATA', 'La respuesta del registro de uso no es válida.');
      }
      let garmentIds: unknown = body.garment_ids;
      if (!Array.isArray(garmentIds)) {
        const { body: items } = await http.request(
          '/rest/v1/wear_event_items?select=garment_id&event_id=eq.' + enc(eventId),
          { token: session.accessToken },
        );
        if (!Array.isArray(items)) {
          throw new DomainError('INVALID_DATA', 'La respuesta del uso no es válida.');
        }
        garmentIds = items
          .filter(isRecord)
          .map((row) => row.garment_id)
          .filter((id): id is string => typeof id === 'string');
      }
      const event: WearEvent = parseWearEvent(
        {
          id: eventId,
          userId: session.userId,
          outfitId,
          garmentIds,
          occurredAt: body.occurred_at,
          idempotencyKey: parsed.idempotencyKey,
        },
        session.userId,
      );
      const outfit = await loadOutfit(outfitId, session.userId, session.accessToken);
      return { outfit, event, replayed: body.replayed === true } satisfies MarkedWear;
    },
  };
}
