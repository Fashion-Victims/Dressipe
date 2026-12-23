/**
 * Domain A contract v1.1 (US-00.8): profile, consent and body photo validation.
 * Additive to index.ts (auth, US-01.x); pure TypeScript so it runs under `node --test`.
 */
import { DomainError } from './result.ts';
import type { CityRef, ConsentRef, ProfileRef } from './index.ts';

export const CONTRACT_VERSION = 'v1.1';
/** Must match the version written by the consent screen (#17) and the demo profile. */
export const CONSENT_VERSION = '1.0';
export const DEMO_USER = 'demo-user-001';

export const BODY_PHOTO_BUCKET = 'body-photos';
export const TRYON_IMAGE_BUCKET = 'tryon-images';
/** v1.1 additive: private profile pictures, one folder per user (US-16). */
export const AVATAR_BUCKET = 'avatars';
export const DOMAIN_A_BUCKETS = [BODY_PHOTO_BUCKET, TRYON_IMAGE_BUCKET, AVATAR_BUCKET] as const;
export type DomainABucket = (typeof DOMAIN_A_BUCKETS)[number];

export const BODY_PHOTO_MAX_BYTES = 4 * 1024 * 1024;
export const BODY_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type BodyPhotoMimeType = (typeof BODY_PHOTO_MIME_TYPES)[number];

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const DISPLAY_NAME_MAX = 40;

export type AssetRef = { bucket: string; path: string };

export type ProfileUpdate = {
  /** v1.1 additive (US-16): shown in the profile and in C's «Hoy» greeting. */
  displayName?: string;
  styleTags?: string[];
  favoriteColors?: string[];
  city?: CityRef | null;
  consent?: ConsentRef | null;
};

export type BodyPhotoUpload = {
  /** Local file URI (native) or blob URL (web), already compressed by #18. */
  uri: string;
  mimeType: BodyPhotoMimeType;
  sizeBytes: number;
  /**
   * Image bytes in base64 (no data: prefix), from the compression step. When present they are
   * uploaded instead of re-reading `uri`, which on Expo Go can return «File not found».
   */
  base64?: string;
};

function object(value: unknown, what: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('INVALID_DATA', 'Los datos de ' + what + ' no son válidos.');
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string, max = 200): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > max) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return value.trim();
}

function isoDate(value: unknown, field: string): string {
  const raw = text(value, field, 40);
  if (!Number.isFinite(Date.parse(raw))) {
    throw new DomainError('INVALID_DATA', 'La fecha ' + field + ' no es válida.');
  }
  return raw;
}

function tagList(value: unknown, field: string, limit = 12): string[] {
  if (!Array.isArray(value) || value.length > limit) {
    throw new DomainError('INVALID_DATA', 'El campo ' + field + ' no es válido.');
  }
  return [...new Set(value.map((item) => text(item, field, 40).toLowerCase()))];
}

function coordinate(value: unknown, field: string, limit: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > limit) {
    throw new DomainError('INVALID_DATA', 'La coordenada ' + field + ' no es válida.');
  }
  return value;
}

/**
 * Name as shown in the app: inner whitespace collapsed, trimmed, 1–40 characters, no control
 * characters. Returns null when the value is not usable (reading stays lenient).
 */
export function cleanDisplayName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.replace(/\s+/g, ' ').trim();
  if (name.length === 0 || name.length > DISPLAY_NAME_MAX || /[\u0000-\u001f\u007f]/.test(name)) {
    return null;
  }
  return name;
}

/** Strict version for writes (profile edit, sign-up metadata). */
export function parseDisplayName(value: unknown): string {
  const name = cleanDisplayName(value);
  if (name === null) {
    throw new DomainError(
      'INVALID_INPUT',
      'Escribe un nombre de 1 a ' + DISPLAY_NAME_MAX + ' caracteres.',
    );
  }
  return name;
}

/** Private storage path: `<userId>/<file>`; never a URL, never outside the user's folder. */
export function isSafeStoragePath(path: string, userId: string): boolean {
  return (
    path.startsWith(userId + '/') &&
    path.length > userId.length + 1 &&
    !path.includes('..') &&
    !path.includes('\\') &&
    !path.includes('//') &&
    !/^(https?:)?\/\//.test(path) &&
    !/[%?:#]/.test(path)
  );
}

export function parseCity(value: unknown): CityRef {
  const raw = object(value, 'la ciudad');
  const city: CityRef = {
    name: text(raw.name, 'ciudad', 120),
    latitude: coordinate(raw.latitude, 'latitud', 90),
    longitude: coordinate(raw.longitude, 'longitud', 180),
  };
  if (raw.countryCode !== undefined && raw.countryCode !== null) {
    const code = text(raw.countryCode, 'país', 2).toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) {
      throw new DomainError('INVALID_DATA', 'El código de país no es válido.');
    }
    city.countryCode = code;
  }
  return city;
}

export function parseConsent(value: unknown): ConsentRef {
  const raw = object(value, 'el consentimiento');
  if (typeof raw.adultConfirmed !== 'boolean') {
    throw new DomainError('INVALID_DATA', 'Falta confirmar la mayoría de edad.');
  }
  return {
    acceptedAt: isoDate(raw.acceptedAt, 'acceptedAt'),
    version: text(raw.version, 'versión', 20),
    adultConfirmed: raw.adultConfirmed,
  };
}

/** True only for an 18+ consent of the current version: required before body photo or try-on. */
export function hasValidConsent(consent: ConsentRef | null | undefined): consent is ConsentRef {
  return Boolean(consent && consent.adultConfirmed && consent.version === CONSENT_VERSION);
}

export function parseAsset(value: unknown, userId: string, buckets: readonly string[]): AssetRef {
  const raw = object(value, 'la imagen');
  const bucket = text(raw.bucket, 'bucket', 60);
  const path = text(raw.path, 'imagen', 500);
  if (!buckets.includes(bucket) || !isSafeStoragePath(path, userId)) {
    throw new DomainError('FORBIDDEN_ASSET', 'Esta imagen no te pertenece.');
  }
  return { bucket, path };
}

/** Strict validation of a ProfileRef (index.ts) plus the additive v1.1 bodyPhotoAsset. */
export function parseProfile(value: unknown, expectedUserId?: string): ProfileRef {
  const raw = object(value, 'el perfil');
  const userId = text(raw.userId, 'userId', 100);
  if (expectedUserId !== undefined && userId !== expectedUserId) {
    throw new DomainError('FORBIDDEN', 'Este perfil no es tuyo.');
  }
  let bodyPhotoPath: string | null = null;
  if (raw.bodyPhotoPath !== null && raw.bodyPhotoPath !== undefined) {
    bodyPhotoPath = text(raw.bodyPhotoPath, 'foto', 500);
    if (!isSafeStoragePath(bodyPhotoPath, userId)) {
      throw new DomainError('FORBIDDEN_ASSET', 'Esta imagen no te pertenece.');
    }
  }
  const profile: ProfileRef = {
    id: text(raw.id, 'id', 100),
    userId,
    styleTags: tagList(raw.styleTags ?? [], 'estilo'),
    favoriteColors: tagList(raw.favoriteColors ?? [], 'color'),
    city: raw.city === null || raw.city === undefined ? null : parseCity(raw.city),
    bodyPhotoPath,
    consent: raw.consent === null || raw.consent === undefined ? null : parseConsent(raw.consent),
    displayName: cleanDisplayName(raw.displayName),
  };
  // v1 → v1.1 compatibility: derive the AssetRef from the legacy path.
  profile.bodyPhotoAsset = bodyPhotoPath
    ? parseAsset(raw.bodyPhotoAsset ?? { bucket: BODY_PHOTO_BUCKET, path: bodyPhotoPath }, userId, [
        BODY_PHOTO_BUCKET,
      ])
    : null;
  // v1.1 additive: the avatar may come as an AssetRef or as the DB column path.
  const avatar =
    raw.avatarAsset ??
    (typeof raw.avatarPath === 'string' && raw.avatarPath
      ? { bucket: AVATAR_BUCKET, path: raw.avatarPath }
      : null);
  profile.avatarAsset = avatar ? parseAsset(avatar, userId, [AVATAR_BUCKET]) : null;
  return profile;
}

export function parseProfileUpdate(value: unknown): ProfileUpdate {
  const raw = object(value, 'el perfil');
  const allowed = ['displayName', 'styleTags', 'favoriteColors', 'city', 'consent'];
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) {
      // userId, bodyPhotoPath, id… are never accepted from the client.
      throw new DomainError('INVALID_INPUT', 'No se puede modificar el campo ' + key + '.');
    }
  }
  const update: ProfileUpdate = {};
  if (raw.displayName !== undefined) update.displayName = parseDisplayName(raw.displayName);
  if (raw.styleTags !== undefined) update.styleTags = tagList(raw.styleTags, 'estilo');
  if (raw.favoriteColors !== undefined) {
    update.favoriteColors = tagList(raw.favoriteColors, 'color');
  }
  if (raw.city !== undefined) update.city = raw.city === null ? null : parseCity(raw.city);
  if (raw.consent !== undefined) {
    update.consent = raw.consent === null ? null : parseConsent(raw.consent);
  }
  return update;
}

export function parseBodyPhotoUpload(value: unknown): BodyPhotoUpload {
  const raw = object(value, 'la foto');
  const uri = text(raw.uri, 'foto', 2000);
  const mimeType = text(raw.mimeType, 'formato', 40);
  if (!BODY_PHOTO_MIME_TYPES.includes(mimeType as BodyPhotoMimeType)) {
    throw new DomainError('INVALID_INPUT', 'Usa una foto JPG, PNG o WebP.');
  }
  if (typeof raw.sizeBytes !== 'number' || raw.sizeBytes <= 0) {
    throw new DomainError('INVALID_INPUT', 'La foto está vacía.');
  }
  if (raw.sizeBytes > BODY_PHOTO_MAX_BYTES) {
    throw new DomainError('PHOTO_TOO_LARGE', 'La foto supera 4 MB. Prueba con otra.');
  }
  const upload: BodyPhotoUpload = {
    uri,
    mimeType: mimeType as BodyPhotoMimeType,
    sizeBytes: raw.sizeBytes,
  };
  if (typeof raw.base64 === 'string' && raw.base64.length > 0) {
    // base64 is 4/3 of the bytes: anything longer cannot fit the 4 MB limit.
    if (raw.base64.length > Math.ceil((BODY_PHOTO_MAX_BYTES * 4) / 3) + 64) {
      throw new DomainError('PHOTO_TOO_LARGE', 'La foto supera 4 MB. Prueba con otra.');
    }
    upload.base64 = raw.base64;
  }
  return upload;
}

/** Same formats as the body photo, smaller limit: the avatar is shown small. */
export function parseAvatarUpload(value: unknown): BodyPhotoUpload {
  const raw = object(value, 'la foto');
  if (typeof raw.sizeBytes === 'number' && raw.sizeBytes > AVATAR_MAX_BYTES) {
    throw new DomainError('PHOTO_TOO_LARGE', 'La foto de perfil supera 2 MB. Prueba con otra.');
  }
  return parseBodyPhotoUpload(raw);
}

export function avatarPathFor(userId: string, mimeType: BodyPhotoMimeType, stamp: string) {
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  return userId + '/avatar-' + stamp.replace(/[^0-9A-Za-z-]/g, '') + '.' + ext;
}

export function bodyPhotoPathFor(userId: string, mimeType: BodyPhotoMimeType, stamp: string) {
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  return userId + '/body-' + stamp.replace(/[^0-9A-Za-z-]/g, '') + '.' + ext;
}
