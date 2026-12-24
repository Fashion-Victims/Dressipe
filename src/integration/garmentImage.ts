/**
 * Firmado de fotos de prendas para las pantallas de C: en live `imagePath` es una ruta
 * privada de Storage (`<usuario>/<archivo>.jpg`), así que se resuelve con el mismo
 * bucket que usa la pestaña Armario. Vive en integración: C nunca importa a B.
 */
import type { GarmentRef } from '../contracts/outfits/index.ts';
import { getWardrobeRuntime } from '../features/wardrobe/runtime.ts';

/** URL mostrable de la prenda; `undefined` si no tiene imagen o el firmado falla. */
export async function resolveGarmentImage(garment: GarmentRef): Promise<string | undefined> {
  if (!garment.imagePath) return undefined;
  try {
    // Mismo firmado que usa la pestaña Armario para mostrar la foto de la prenda.
    return await getWardrobeRuntime().wardrobe.resolveAsset({
      bucket: 'garment-images',
      path: garment.imagePath,
    });
  } catch {
    return undefined;
  }
}
