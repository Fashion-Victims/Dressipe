/**
 * Doubles of B (getGarment), C (getOutfit) and D (/lookbook/save receiver)
 * following the v1.1 agreement. Replace with the real public ports in F1 (#83).
 */
import { DomainError, result } from '../../contracts/tryon/index.ts';
import type { SaveLookRequest, TryonGarment, TryonOutfit } from '../../contracts/tryon/index.ts';
import type {
  GarmentLookupPort,
  LookSaverPort,
  OutfitLookupPort,
} from '../../contracts/tryon/ports.ts';
import { fixtureGarments, fixtureOutfits } from './fixtures.ts';

export function createFakeGarments(garments: TryonGarment[] = fixtureGarments): GarmentLookupPort {
  return {
    getGarment: (id) =>
      result(async () => {
        const garment = garments.find((item) => item.id === id);
        if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
        return structuredClone(garment);
      }),
  };
}

export function createFakeOutfits(outfits: TryonOutfit[] = fixtureOutfits): OutfitLookupPort {
  return {
    getOutfit: (id) =>
      result(async () => {
        const outfit = outfits.find((item) => item.id === id);
        if (!outfit) throw new DomainError('NOT_FOUND', 'No se ha encontrado este outfit.');
        return structuredClone(outfit);
      }),
  };
}

/** Fake receiver for D's /lookbook/save: records what A would hand over. */
export function createFakeLookSaver(): LookSaverPort & { received: SaveLookRequest[] } {
  const received: SaveLookRequest[] = [];
  return {
    received,
    openSaveLook: (request) =>
      result(async () => {
        received.push(structuredClone(request));
      }),
  };
}
