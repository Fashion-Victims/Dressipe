/**
 * Firmado compartido de fotos de prendas para las pantallas de C («Hoy», propuestas y
 * detalle): en live `imagePath` es una ruta privada de Storage (`<usuario>/<archivo>.jpg`),
 * no una URI mostrable, así que la resuelve la capa de integración a una URL firmada.
 * C solo conoce el puerto opcional; quién firma es `src/integration/*`.
 */
import type { GarmentRef } from '../../contracts/outfits/index.ts';
import { isDisplayableImagePath } from './outfitDetailModel.ts';

/** URL mostrable de una prenda; `undefined` si no tiene imagen o el firmado falla. */
export type GarmentImageResolver = (garment: GarmentRef) => Promise<string | undefined>;

/**
 * Firma (como mucho `limit`) fotos con ruta de Storage: las que ya son mostrables se
 * dejan para la vista y una que falla se omite en lugar de romper la pantalla.
 */
export async function resolveGarmentImages(
  resolve: GarmentImageResolver | undefined,
  garments: GarmentRef[],
  limit = 12,
): Promise<Record<string, string>> {
  if (!resolve) return {};
  const pending = garments
    .filter((garment) => !isDisplayableImagePath(garment.imagePath))
    .slice(0, limit)
    .map(async (garment) => [garment.id, await resolve(garment).catch(() => undefined)] as const);
  const entries = await Promise.all(pending);
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => !!entry[1]));
}
