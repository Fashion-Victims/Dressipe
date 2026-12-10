import {
  DomainError,
  parseProfileForOutfits,
  parseSaveLookRequest,
  parseTryonRequest,
  result,
  unwrap,
} from '../../contracts/outfits/index.ts';
import type {
  GarmentRef,
  ProfileRef,
  SaveLookRequest,
  TryonRequest,
} from '../../contracts/outfits/index.ts';
import type {
  GarmentCatalogPort,
  ProfileLookupPort,
  SaveLookRequestPort,
  TryonRequestPort,
} from '../../contracts/outfits/ports.ts';
import { DEMO_USER, fixtureCities, fixtureGarments } from './fixtures.ts';

/**
 * Doble local de B (listGarments/getGarment). Devuelve copias y nunca importa el
 * módulo real de B. Se sustituye por el adaptador real en F1 (#83).
 */
export function createFakeGarments(
  garments: GarmentRef[] = fixtureGarments,
  userId = DEMO_USER,
): GarmentCatalogPort {
  return {
    listGarments: () =>
      result(async () =>
        garments
          .filter((garment) => garment.userId === userId)
          .map((garment) => structuredClone(garment)),
      ),
    getGarment: (id) =>
      result(async () => {
        const garment = garments.find((item) => item.id === id);
        if (!garment) throw new DomainError('NOT_FOUND', 'No se ha encontrado esta prenda.');
        return structuredClone(garment);
      }),
  };
}

/** Doble local de A: perfil de ejemplo con la ciudad demo. */
export function createFakeProfile(
  profile: ProfileRef = {
    userId: DEMO_USER,
    styleTags: ['casual', 'elegante'],
    city: fixtureCities[0],
  },
  userId = DEMO_USER,
): ProfileLookupPort {
  return {
    getProfile: () => result(async () => parseProfileForOutfits(profile, userId)),
  };
}

/** Adaptador falso de A: registra la petición de prueba virtual sin llamar a IA. */
export function createFakeTryonRequests(): TryonRequestPort & { received: TryonRequest[] } {
  const received: TryonRequest[] = [];
  return {
    received,
    requestTryon: (request) =>
      result(async () => {
        received.push(structuredClone(parseTryonRequest(request)));
        return { requested: true as const };
      }),
  };
}

/** Adaptador falso de D: registra el look que C le entregaría, sin escribirlo. */
export function createFakeSaveLookRequests(): SaveLookRequestPort & {
  received: SaveLookRequest[];
} {
  const received: SaveLookRequest[] = [];
  return {
    received,
    saveLook: (request) =>
      result(async () => {
        received.push(structuredClone(parseSaveLookRequest(request)));
        return { accepted: true as const };
      }),
  };
}

/** Atajo para consumir el doble con excepciones desde pruebas y arnés. */
export function unwrapGarments(port: GarmentCatalogPort) {
  return {
    list: async () => unwrap(await port.listGarments()),
    get: async (id: string) => unwrap(await port.getGarment(id)),
  };
}
