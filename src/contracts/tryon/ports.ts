import { result, unwrap } from './index.ts';
import type {
  Result,
  SaveLookRequest,
  TryonGarment,
  TryonOutfit,
  TryonRef,
  TryonRequest,
} from './index.ts';

/** Internal port (exceptions), implemented by the fixture mock and the real adapter. */
export interface TryonPort {
  createTryon(request: TryonRequest): Promise<TryonRef[]>;
  getTryon(id: string): Promise<TryonRef>;
}

export interface PublicTryonPort {
  createTryon(request: TryonRequest): Promise<Result<TryonRef[]>>;
  getTryon(id: string): Promise<Result<TryonRef>>;
}

export function publishTryonPort(port: TryonPort): PublicTryonPort {
  return {
    createTryon: (request) => result(() => port.createTryon(request)),
    getTryon: (id) => result(() => port.getTryon(id)),
  };
}

export function consumePublicTryon(port: PublicTryonPort): TryonPort {
  return {
    createTryon: async (request) => unwrap(await port.createTryon(request)),
    getTryon: async (id) => unwrap(await port.getTryon(id)),
  };
}

// ---------- Foreign ports consumed by A (doubled locally in features/tryon/doubles.ts) ----------

/** B · getGarment(id) → GarmentRef (A only reads the fields in TryonGarment). */
export interface GarmentLookupPort {
  getGarment(id: string): Promise<Result<TryonGarment>>;
}

/** C · getOutfit(id) → OutfitRef. */
export interface OutfitLookupPort {
  getOutfit(id: string): Promise<Result<TryonOutfit>>;
}

/** D · /lookbook/save receiver. A only hands over the request; D owns the screen. */
export interface LookSaverPort {
  openSaveLook(request: SaveLookRequest): Promise<Result<void>>;
}
