/**
 * Live reads the try-on screen needs (#23): the outfit, its garments and signed image URLs.
 * A reads B/C data only through the v1.1 contract columns, with the user's own token (RLS),
 * and never imports B/C modules. Integration (#83) can inject B/C public ports instead.
 */
import { DomainError } from '../../contracts/account/index.ts';
import type { Session } from '../../contracts/account/index.ts';
import type { SessionSource } from '../../contracts/account/ports.ts';
import type { AssetRef, TryonGarment, TryonOutfit } from '../../contracts/tryon/index.ts';
import { createSupabaseHttp, isRecord } from '../account/http.ts';
import type { SupabaseConfig } from '../account/http.ts';

export type OutfitWithGarments = { outfit: TryonOutfit; garments: TryonGarment[] };

export type TryonLookups = {
  loadOutfit(outfitId: string): Promise<OutfitWithGarments>;
  /** Short-lived signed URL for one of the user's private images. */
  signedUrl(asset: AssetRef): Promise<string>;
};

const SIGNABLE = new Set(['garment-images', 'tryon-images', 'body-photos', 'avatars']);

export function mapGarmentRow(row: unknown): TryonGarment {
  if (!isRecord(row) || typeof row.id !== 'string' || typeof row.user_id !== 'string') {
    throw new DomainError('INVALID_DATA', 'Los datos de la prenda no son válidos.');
  }
  const garment: TryonGarment = {
    id: row.id,
    userId: row.user_id,
    imagePath: String(row.image_path ?? ''),
    category: String(row.category ?? ''),
    tryonable: row.tryonable === true,
    status: row.status === 'ready' || row.status === 'error' ? row.status : 'pending',
    archived: row.archived === true,
  };
  if (typeof row.name === 'string' && row.name.trim()) garment.name = row.name.trim();
  return garment;
}

export function createSupabaseLookups(
  options: SupabaseConfig & { session: SessionSource },
): TryonLookups {
  const http = createSupabaseHttp(options);

  async function requireSession(): Promise<Session> {
    const session = await options.session();
    if (!session?.accessToken) {
      throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para usar el probador.');
    }
    return session;
  }

  return {
    async loadOutfit(outfitId) {
      const session = await requireSession();
      const { body } = await http.request(
        '/rest/v1/outfits?select=id,user_id,outfit_items(garment_id)&id=eq.' +
          encodeURIComponent(outfitId) +
          '&user_id=eq.' +
          encodeURIComponent(session.userId),
        { method: 'GET', token: session.accessToken },
      );
      const row = Array.isArray(body) ? body[0] : undefined;
      if (!isRecord(row) || !Array.isArray(row.outfit_items)) {
        throw new DomainError('NOT_FOUND', 'No se ha encontrado este outfit.');
      }
      const garmentIds = row.outfit_items
        .map((item) => (isRecord(item) ? item.garment_id : undefined))
        .filter((id): id is string => typeof id === 'string');
      const outfit: TryonOutfit = { id: outfitId, userId: session.userId, garmentIds };
      if (garmentIds.length === 0) return { outfit, garments: [] };

      const { body: rows } = await http.request(
        '/rest/v1/garments?select=id,user_id,name,image_path,category,tryonable,status,archived' +
          '&user_id=eq.' +
          encodeURIComponent(session.userId) +
          '&id=in.(' +
          garmentIds.map(encodeURIComponent).join(',') +
          ')',
        { method: 'GET', token: session.accessToken },
      );
      const byId = new Map(
        (Array.isArray(rows) ? rows : []).map((item) => {
          const garment = mapGarmentRow(item);
          return [garment.id, garment] as const;
        }),
      );
      // Keep outfit order; garments deleted meanwhile simply disappear.
      const garments = garmentIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
      return { outfit, garments };
    },

    async signedUrl(asset) {
      const session = await requireSession();
      if (!SIGNABLE.has(asset.bucket) || !asset.path.startsWith(session.userId + '/')) {
        throw new DomainError('FORBIDDEN_ASSET', 'Esta imagen no te pertenece.');
      }
      const { body } = await http.request(
        '/storage/v1/object/sign/' +
          asset.bucket +
          '/' +
          asset.path.split('/').map(encodeURIComponent).join('/'),
        {
          method: 'POST',
          token: session.accessToken,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiresIn: 3600 }),
        },
      );
      const signed = isRecord(body) && typeof body.signedURL === 'string' ? body.signedURL : '';
      if (!signed)
        throw new DomainError('INVALID_DATA', 'No se ha podido preparar la imagen.', true);
      return /^https?:\/\//.test(signed) ? signed : http.base + '/storage/v1' + signed;
    },
  };
}
