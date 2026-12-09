import { DomainError, result } from './index.ts';
import type { DomainDPort, GarmentRef, OutfitDraft, OutfitRef, Result, WardrobePort, OutfitPort, SaveLookRequest } from './index.ts';

export interface PublicWardrobePort { listGarments(): Promise<Result<GarmentRef[]>> }
export interface PublicOutfitPort { saveOutfit(draft: OutfitDraft): Promise<Result<OutfitRef>> }
export function unwrap<T>(value: Result<T>): T {
  if (value.ok) return value.data;
  throw new DomainError(value.error.code, value.error.message, value.error.retryable);
}
/** Adapt the agreed Result<T> boundary to D's internal exception-based services. */
export function consumePublicPorts(ports: { wardrobe: PublicWardrobePort; outfits: PublicOutfitPort }): { wardrobe: WardrobePort; outfits: OutfitPort } {
  return {
    wardrobe: { listGarments: async () => unwrap(await ports.wardrobe.listGarments()) },
    outfits: { saveOutfit: async (draft) => unwrap(await ports.outfits.saveOutfit(draft)) },
  };
}
/** Public producer API: all operations preserve the agreement's Result<T> envelope. */
export function publishLookbookPort(domain: DomainDPort, newId: () => string = () => globalThis.crypto.randomUUID()) {
  const keys = new WeakMap<SaveLookRequest, string>();
  return {
    analyzeInspiration: (input: Parameters<DomainDPort['analyzeInspiration']>[0]) => result(() => domain.analyzeInspiration(input)),
    matchInspiration: (...args: Parameters<DomainDPort['matchInspiration']>) => result(() => domain.matchInspiration(...args)),
    saveLook: (request: SaveLookRequest & { name: string }) => result(() => {
      const key = request.idempotencyKey ?? keys.get(request) ?? newId();
      keys.set(request, key);
      return domain.saveLook({ ...request, idempotencyKey: key });
    }),
    listLooks: () => result(() => domain.listLooks()),
    getLook: (id: string) => result(() => domain.getLook(id)),
    resolveAsset: (asset: Parameters<DomainDPort['resolveAsset']>[0]) => result(() => domain.resolveAsset(asset)),
  };
}
