/**
 * Domain A public contract v1.1: session, profile, consent and body photo.
 * Pure TypeScript (no React Native imports) so it runs under `node --test`.
 */

export const CONTRACT_VERSION = 'v1.1';
export const CONSENT_VERSION = '2026-12';
export const DEMO_USER = 'demo-user-001';

export const BODY_PHOTO_BUCKET = 'body-photos';
export const TRYON_IMAGE_BUCKET = 'tryon-images';
export const DOMAIN_A_BUCKETS = [BODY_PHOTO_BUCKET, TRYON_IMAGE_BUCKET] as const;
export type DomainABucket = (typeof DOMAIN_A_BUCKETS)[number];

export const BODY_PHOTO_MAX_BYTES = 4 * 1024 * 1024;
export const BODY_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type BodyPhotoMimeType = (typeof BODY_PHOTO_MIME_TYPES)[number];

// ---------- Shared envelope ----------

export type Failure = { code: string; message: string; retryable: boolean };
export type Result<T> = { ok: true; data: T } | { ok: false; error: Failure };

export class DomainError extends Error {
  code: string;
  retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.retryable = retryable;
  }
}

const FALLBACK_MESSAGE = 'Algo ha fallado. Inténtalo de nuevo.';

export function toFailure(error: unknown): Failure {
  if (error instanceof DomainError) {
    return { code: error.code, message: error.message, retryable: error.retryable };
  }
  return { code: 'UNAVAILABLE', message: FALLBACK_MESSAGE, retryable: true };
}

export async function result<T>(operation: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await operation() };
  } catch (error) {
    return { ok: false, error: toFailure(error) };
  }
}

export function unwrap<T>(value: Result<T>): T {
  if (value.ok) return value.data;
  throw new DomainError(value.error.code, value.error.message, value.error.retryable);
}

// ---------- Types ----------

export type AssetRef = { bucket: string; path: string };

export type CityRef = {
  name: string;
  latitude: number;
  longitude: number;
  countryCode?: string;
};

export type Consent = {
  acceptedAt: string;
  version: string;
  adultConfirmed: boolean;
};

export type ProfileRef = {
  id: string;
  userId: string;
  styleTags: string[];
  city: CityRef | null;
  bodyPhotoPath: string | null;
  consent: Consent | null;
  /** v1.1 additive field; bodyPhotoPath stays for v1 consumers. */
  bodyPhotoAsset?: AssetRef | null;
};

export type ProfileUpdate = {
  styleTags?: string[];
  city?: CityRef | null;
  consent?: Consent | null;
};

export type Session = { userId: string; accessToken: string; expiresAt?: string };

export type Credentials = { email: string; password: string };

export type SignUpOutcome = { session: Session | null; needsConfirmation: boolean };

export type BodyPhotoUpload = {
  /** Local file URI (native) or blob URL (web), already compressed by #18. */
  uri: string;
  mimeType: BodyPhotoMimeType;
  sizeBytes: number;
};

// ---------- Validation helpers ----------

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

// ---------- Parsers (producer and consumer side use the same rules) ----------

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

export function parseConsent(value: unknown): Consent {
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
export function hasValidConsent(consent: Consent | null | undefined): consent is Consent {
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
    city: raw.city === null || raw.city === undefined ? null : parseCity(raw.city),
    bodyPhotoPath,
    consent: raw.consent === null || raw.consent === undefined ? null : parseConsent(raw.consent),
  };
  // v1 → v1.1 compatibility: derive the AssetRef from the legacy path.
  profile.bodyPhotoAsset = bodyPhotoPath
    ? parseAsset(raw.bodyPhotoAsset ?? { bucket: BODY_PHOTO_BUCKET, path: bodyPhotoPath }, userId, [
        BODY_PHOTO_BUCKET,
      ])
    : null;
  return profile;
}

export function parseProfileUpdate(value: unknown): ProfileUpdate {
  const raw = object(value, 'el perfil');
  const allowed = ['styleTags', 'city', 'consent'];
  for (const key of Object.keys(raw)) {
    if (!allowed.includes(key)) {
      // userId, bodyPhotoPath, id… are never accepted from the client.
      throw new DomainError('INVALID_INPUT', 'No se puede modificar el campo ' + key + '.');
    }
  }
  const update: ProfileUpdate = {};
  if (raw.styleTags !== undefined) update.styleTags = tagList(raw.styleTags, 'estilo');
  if (raw.city !== undefined) update.city = raw.city === null ? null : parseCity(raw.city);
  if (raw.consent !== undefined) {
    update.consent = raw.consent === null ? null : parseConsent(raw.consent);
  }
  return update;
}

export function parseCredentials(value: unknown): Credentials {
  const raw = object(value, 'acceso');
  const email = text(raw.email, 'email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new DomainError('INVALID_INPUT', 'Introduce un email válido.');
  }
  if (typeof raw.password !== 'string' || raw.password.length < 8 || raw.password.length > 72) {
    throw new DomainError('INVALID_INPUT', 'La contraseña debe tener entre 8 y 72 caracteres.');
  }
  return { email, password: raw.password };
}

export function parseSession(value: unknown): Session {
  const raw = object(value, 'la sesión');
  const session: Session = {
    userId: text(raw.userId, 'userId', 100),
    accessToken: text(raw.accessToken, 'token', 4000),
  };
  if (raw.expiresAt !== undefined) session.expiresAt = isoDate(raw.expiresAt, 'expiresAt');
  return session;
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
  return { uri, mimeType: mimeType as BodyPhotoMimeType, sizeBytes: raw.sizeBytes };
}

export function bodyPhotoPathFor(userId: string, mimeType: BodyPhotoMimeType, stamp: string) {
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  return userId + '/body-' + stamp.replace(/[^0-9A-Za-z-]/g, '') + '.' + ext;
}
