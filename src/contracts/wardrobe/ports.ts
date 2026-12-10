import { DomainError, result } from './index.ts';
import type { AssetRef, GarmentFilter, GarmentRef, Result } from './index.ts';

export interface WardrobeReadPort {
  listGarments(filter?: GarmentFilter): Promise<GarmentRef[]>;
  getGarment(id: string): Promise<GarmentRef>;
  resolveAsset(asset: AssetRef): Promise<string>;
}

export interface PublicWardrobePort {
  listGarments(filter?: GarmentFilter): Promise<Result<GarmentRef[]>>;
  getGarment(id: string): Promise<Result<GarmentRef>>;
  resolveAsset(asset: AssetRef): Promise<Result<string>>;
}

export function unwrap<T>(value: Result<T>): T {
  if (value.ok) return value.data;
  throw new DomainError(value.error.code, value.error.message, value.error.retryable);
}

/** Adapt the agreed Result<T> boundary back into an exception-based internal port. */
export function consumePublicWardrobe(port: PublicWardrobePort): WardrobeReadPort {
  return {
    listGarments: async (filter) => unwrap(await port.listGarments(filter)),
    getGarment: async (id) => unwrap(await port.getGarment(id)),
    resolveAsset: async (asset) => unwrap(await port.resolveAsset(asset)),
  };
}

/** Public producer API: every operation preserves the agreement's Result<T> envelope. */
export function publishWardrobePort(port: WardrobeReadPort): PublicWardrobePort {
  return {
    listGarments: (filter) => result(() => port.listGarments(filter)),
    getGarment: (id) => result(() => port.getGarment(id)),
    resolveAsset: (asset) => result(() => port.resolveAsset(asset)),
  };
}
