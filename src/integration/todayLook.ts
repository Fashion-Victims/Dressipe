// Pure part of the «Hoy» composition: no React Native imports, safe for `node --test`.
import type { DomainDPort } from '../contracts/lookbook/index.ts';
import type { TodayLook } from '../features/outfits/useTodayScreen.ts';

/**
 * Último look del lookbook (D) con sus imágenes firmadas, para la card «Último look».
 * Una imagen que no se puede resolver se omite; si D no responde, la portada sigue sin él.
 */
export async function latestLookFromLookbook(
  domain: Pick<DomainDPort, 'listLooks' | 'resolveAsset'>,
): Promise<TodayLook | null> {
  const looks = await domain.listLooks();
  const latest = [...looks].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!latest) return null;
  const images = await Promise.all(
    latest.assets.map(async (asset, index) => {
      try {
        const uri = await domain.resolveAsset(asset);
        return { garmentId: latest.garmentIds[index] ?? asset.path, uri };
      } catch {
        return null;
      }
    }),
  );
  return {
    id: latest.id,
    name: latest.name,
    ...(latest.outfitId ? { outfitId: latest.outfitId } : {}),
    createdAt: latest.createdAt,
    images: images.filter((image): image is { garmentId: string; uri: string } => image !== null),
  };
}
