/**
 * Domain A public contract v1.1: virtual try-on.
 * Route /tryon/[id] receives an outfitId (never a tryonId).
 */
import {
  DomainError,
  TRYON_IMAGE_BUCKET,
  isSafeStoragePath,
  parseAsset,
} from '../account/index.ts';
import type { AssetRef } from '../account/index.ts';

export { DomainError, result, unwrap, toFailure } from '../account/index.ts';
export type { AssetRef, Failure, Result } from '../account/index.ts';

export const TRYON_STATUSES = ['pending', 'processing', 'ready', 'rejected', 'error'] as const;
export type TryonStatus = (typeof TRYON_STATUSES)[number];
export const TERMINAL_STATUSES: readonly TryonStatus[] = ['ready', 'rejected', 'error'];

/** Max garments per request; each one costs one provider credit. */
export const TRYON_MAX_GARMENTS = 4;

export const TRYON_ERROR_CODES = [
  'GARMENT_REJECTED',
  'GARMENT_NOT_TRYONABLE',
  'CONSENT_REQUIRED',
  'BODY_PHOTO_REQUIRED',
  'QUOTA_EXCEEDED',
  'PROVIDER_ERROR',
  'EXPIRED',
] as const;
export type TryonErrorCode = (typeof TRYON_ERROR_CODES)[number];

export type TryonRequest = { outfitId?: string; garmentIds: string[] };

export type TryonRef = {
  id: string;
  userId: string;
  garmentId: string;
  outfitId?: string;
  status: TryonStatus;
  imagePath?: string;
  /** v1.1 additive field; imagePath stays for v1 consumers. */
  asset?: AssetRef;
  errorCode?: string;
  createdAt?: string;
  /**
   * Additive (A only): set when the provider image could not be copied to our storage yet.
   * The public provider URL works until expiresAt (24 h); the server keeps retrying the copy.
   */
  previewUrl?: string;
  expiresAt?: string;
  /**
   * Additive (A only): where the tried garment is in the result image, as fractions (0–1) of the
   * image width and height. Located by a vision call after the try-on; null when unknown.
   */
  garmentPoint?: GarmentPoint | null;
};

export type GarmentPoint = { x: number; y: number };

/** A point inside the image (both coordinates finite and within 0–1), or null. */
export function parseGarmentPoint(value: unknown): GarmentPoint | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { x, y } = value as Record<string, unknown>;
  const inside = (n: unknown): n is number =>
    typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
  return inside(x) && inside(y) ? { x, y } : null;
}

/** Clothsy deletes its result images after 24 h. */
export const TRYON_PROVIDER_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Minimal views of foreign data A needs. Structural copies of the v1.1
 * agreement in #1: A never imports B/C code.
 */
export type TryonGarment = {
  id: string;
  userId: string;
  /** Optional display name (GarmentRef.name); the UI falls back to the category label. */
  name?: string;
  imagePath: string;
  category: string;
  tryonable: boolean;
  status: 'pending' | 'ready' | 'error';
  archived?: boolean;
};

export type TryonOutfit = { id: string; userId: string; garmentIds: string[] };

/** D · SaveLookRequest sent when the user taps «Guardar» on a try-on result. */
export type SaveLookRequest = {
  outfitId?: string;
  garmentIds: string[];
  imagePaths: string[];
  suggestedName?: string;
};

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('INVALID_DATA', 'Los datos de la prueba no son válidos.');
  }
  return value as Record<string, unknown>;
}

function id(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 100) {
    throw new DomainError('INVALID_INPUT', 'El campo ' + field + ' no es válido.');
  }
  return value.trim();
}

export function parseTryonRequest(value: unknown): TryonRequest {
  const raw = object(value);
  for (const key of Object.keys(raw)) {
    if (key !== 'outfitId' && key !== 'garmentIds') {
      // userId, body photo and consent are resolved server-side by A.
      throw new DomainError('INVALID_INPUT', 'No se acepta el campo ' + key + '.');
    }
  }
  if (!Array.isArray(raw.garmentIds) || raw.garmentIds.length === 0) {
    throw new DomainError('INVALID_INPUT', 'Elige al menos una prenda para probar.');
  }
  if (raw.garmentIds.length > TRYON_MAX_GARMENTS) {
    throw new DomainError(
      'INVALID_INPUT',
      'Puedes probar como máximo ' + TRYON_MAX_GARMENTS + ' prendas a la vez.',
    );
  }
  const garmentIds = raw.garmentIds.map((item) => id(item, 'garmentId'));
  if (new Set(garmentIds).size !== garmentIds.length) {
    throw new DomainError('INVALID_INPUT', 'Hay prendas repetidas.');
  }
  const request: TryonRequest = { garmentIds };
  if (raw.outfitId !== undefined) request.outfitId = id(raw.outfitId, 'outfitId');
  return request;
}

export function parseTryon(value: unknown, expectedUserId?: string): TryonRef {
  const raw = object(value);
  const userId = id(raw.userId, 'userId');
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN', 'Esta prueba no es tuya.');
  }
  const status = raw.status as TryonStatus;
  if (!TRYON_STATUSES.includes(status)) {
    throw new DomainError('INVALID_DATA', 'El estado de la prueba no es válido.');
  }
  const tryon: TryonRef = {
    id: id(raw.id, 'id'),
    userId,
    garmentId: id(raw.garmentId, 'garmentId'),
    status,
  };
  if (raw.outfitId !== undefined && raw.outfitId !== null) {
    tryon.outfitId = id(raw.outfitId, 'outfitId');
  }
  if (raw.imagePath !== undefined && raw.imagePath !== null) {
    if (typeof raw.imagePath !== 'string' || !isSafeStoragePath(raw.imagePath, userId)) {
      throw new DomainError('FORBIDDEN_ASSET', 'Esta imagen no te pertenece.');
    }
    tryon.imagePath = raw.imagePath;
    tryon.asset = parseAsset(
      raw.asset ?? { bucket: TRYON_IMAGE_BUCKET, path: raw.imagePath },
      userId,
      [TRYON_IMAGE_BUCKET],
    );
  }
  if (raw.previewUrl !== undefined && raw.previewUrl !== null) {
    if (typeof raw.previewUrl !== 'string' || !/^https:\/\/[^\s]+$/.test(raw.previewUrl)) {
      throw new DomainError('INVALID_DATA', 'La imagen de la prueba no es válida.');
    }
    tryon.previewUrl = raw.previewUrl;
  }
  if (typeof raw.expiresAt === 'string' && !Number.isNaN(Date.parse(raw.expiresAt))) {
    tryon.expiresAt = raw.expiresAt;
  }
  if (status === 'ready' && !tryon.imagePath && !tryon.previewUrl) {
    throw new DomainError('INVALID_DATA', 'La prueba terminada no tiene imagen.');
  }
  if (raw.errorCode !== undefined && raw.errorCode !== null) {
    tryon.errorCode = id(raw.errorCode, 'errorCode');
  }
  if ((status === 'rejected' || status === 'error') && !tryon.errorCode) {
    tryon.errorCode = status === 'rejected' ? 'GARMENT_REJECTED' : 'PROVIDER_ERROR';
  }
  if (typeof raw.createdAt === 'string') tryon.createdAt = raw.createdAt;
  if (raw.garmentPoint !== undefined) tryon.garmentPoint = parseGarmentPoint(raw.garmentPoint);
  return tryon;
}

export function isTerminal(tryon: TryonRef): boolean {
  return TERMINAL_STATUSES.includes(tryon.status);
}

/** Categories the provider cannot dress, even if B's tryonable flag says otherwise (#25). */
export const NON_TRYON_CATEGORIES: readonly string[] = ['shoes', 'bag', 'accessory'];

export function isTryonCategory(category: string): boolean {
  return !NON_TRYON_CATEGORIES.includes(category);
}

/** Only ready, not archived, tryonable garments of the same user can be sent (#25). */
export function canTryOn(garment: TryonGarment, userId: string): boolean {
  return (
    garment.userId === userId &&
    garment.status === 'ready' &&
    garment.archived !== true &&
    garment.tryonable === true &&
    isTryonCategory(garment.category)
  );
}

/** Builds D's SaveLookRequest from finished try-ons, keeping only ready images. */
export function toSaveLookRequest(tryons: TryonRef[], outfitId?: string): SaveLookRequest {
  const ready = tryons.filter((item) => item.status === 'ready' && item.imagePath);
  if (ready.length === 0) {
    throw new DomainError('INVALID_INPUT', 'Aún no hay ninguna prueba lista para guardar.');
  }
  const request: SaveLookRequest = {
    garmentIds: ready.map((item) => item.garmentId),
    imagePaths: ready.map((item) => item.imagePath as string),
  };
  if (outfitId) request.outfitId = outfitId;
  return request;
}
