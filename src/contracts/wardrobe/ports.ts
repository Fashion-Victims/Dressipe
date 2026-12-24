import { DomainError, result } from './index.ts';
import type {
  AssetRef,
  CreateGarmentInput,
  GarmentFilter,
  GarmentRef,
  GarmentTags,
  GarmentUsage,
  OutfitRef,
  Result,
  UpdateGarmentInput,
  UpdateGarmentTagsInput,
} from './index.ts';

export type UploadGarmentImageInput = {
  id: string;
  uri: string;
  mimeType: string;
  size: number;
  /**
   * JPEG bytes in base64. On Expo Go `fetch(fileUri)` can answer «File not found», and that
   * text was being stored as the photo (14 bytes). When present, these bytes are uploaded.
   */
  base64?: string;
};

export interface WardrobeReadPort {
  listGarments(filter?: GarmentFilter): Promise<GarmentRef[]>;
  getGarment(id: string): Promise<GarmentRef>;
  resolveAsset(asset: AssetRef): Promise<string>;
  getGarmentUsage(garmentId: string): Promise<GarmentUsage>;
  listOutfitsByGarment(garmentId: string): Promise<OutfitRef[]>;
}

export interface WardrobeWritePort {
  uploadGarmentImage(input: UploadGarmentImageInput): Promise<AssetRef>;
  createGarment(input: CreateGarmentInput): Promise<GarmentRef>;
  tagGarment(id: string): Promise<GarmentTags>;
  updateGarment(input: UpdateGarmentInput): Promise<GarmentRef>;
  updateGarmentTags(input: UpdateGarmentTagsInput): Promise<GarmentRef>;
  archiveGarment(id: string): Promise<GarmentRef>;
  deleteGarment(id: string): Promise<void>;
}

export type WardrobePort = WardrobeReadPort & WardrobeWritePort;

export interface PublicWardrobePort {
  listGarments(filter?: GarmentFilter): Promise<Result<GarmentRef[]>>;
  getGarment(id: string): Promise<Result<GarmentRef>>;
  resolveAsset(asset: AssetRef): Promise<Result<string>>;
  getGarmentUsage(garmentId: string): Promise<Result<GarmentUsage>>;
  listOutfitsByGarment(garmentId: string): Promise<Result<OutfitRef[]>>;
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
    getGarmentUsage: async (id) => unwrap(await port.getGarmentUsage(id)),
    listOutfitsByGarment: async (id) => unwrap(await port.listOutfitsByGarment(id)),
  };
}

/** Public producer API: every operation preserves the agreement's Result<T> envelope. */
export function publishWardrobePort(port: WardrobeReadPort): PublicWardrobePort {
  return {
    listGarments: (filter) => result(() => port.listGarments(filter)),
    getGarment: (id) => result(() => port.getGarment(id)),
    resolveAsset: (asset) => result(() => port.resolveAsset(asset)),
    getGarmentUsage: (id) => result(() => port.getGarmentUsage(id)),
    listOutfitsByGarment: (id) => result(() => port.listOutfitsByGarment(id)),
  };
}
