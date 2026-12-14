import { DomainError, unwrap } from '../../contracts/outfits/index.ts';
import type {
  OutfitRef,
  OutfitSuggestion,
  SaveLookRequest,
} from '../../contracts/outfits/index.ts';
import type {
  OutfitsPort,
  ProfileLookupPort,
  SaveLookRequestPort,
  TryonRequestPort,
} from '../../contracts/outfits/ports.ts';

/**
 * Escenario productor/consumidor en aislamiento:
 * C propone un outfit, A lo recibe para la prueba virtual y D para guardarlo.
 * Ningún puerto ajeno se importa desde su dominio; todos son dobles locales.
 */
export async function suggestForProfile(
  outfits: OutfitsPort,
  profile: ProfileLookupPort,
  occasion: string,
  limit?: number,
): Promise<OutfitSuggestion[]> {
  const data = unwrap(await profile.getProfile());
  return outfits.suggestOutfits({
    occasion,
    ...(data.city ? { city: data.city } : {}),
    ...(limit === undefined ? {} : { limit }),
  });
}

/** C → A: petición de prueba virtual. Solo se entrega la petición, no se genera IA. */
export async function requestTryonForOutfit(
  outfit: OutfitRef,
  port: TryonRequestPort,
): Promise<{ requested: true }> {
  if (outfit.garmentIds.length === 0) {
    throw new DomainError('INVALID_INPUT', 'El outfit no tiene prendas para probar.');
  }
  return unwrap(
    await port.requestTryon({ outfitId: outfit.id, garmentIds: [...outfit.garmentIds] }),
  );
}

/** C → D: petición de guardado. D es dueña de /lookbook/save y de su pantalla. */
export async function saveOutfitAsLook(
  outfit: OutfitRef,
  imagePaths: string[],
  port: SaveLookRequestPort,
  suggestedName?: string,
): Promise<{ accepted: true }> {
  if (imagePaths.length === 0) {
    throw new DomainError('INVALID_INPUT', 'Falta la imagen del look.');
  }
  const request: SaveLookRequest = {
    outfitId: outfit.id,
    garmentIds: [...outfit.garmentIds],
    imagePaths: [...imagePaths],
    ...(suggestedName === undefined ? {} : { suggestedName }),
  };
  return unwrap(await port.saveLook(request));
}
