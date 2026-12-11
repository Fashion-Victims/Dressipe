/**
 * US-03 (#19): "is this a full-body photo of one person?" check, shared by the app and the
 * `check-body-photo` Edge Function. Pure TypeScript, no network.
 */
import { DomainError } from './result.ts';

/** The small copy sent for the check: long side and size limits. */
export const BODY_CHECK_MAX_DIMENSION = 768;
export const BODY_CHECK_MAX_BYTES = 1024 * 1024;
export const BODY_CHECK_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type BodyCheckMimeType = (typeof BODY_CHECK_MIME_TYPES)[number];

export type BodyCheckRequest = { imageBase64: string; mimeType: BodyCheckMimeType };

/** What the vision model reports; only what is visible, no judgement about the person. */
export type BodyCheckVerdict = {
  personCount: number;
  headVisible: boolean;
  feetVisible: boolean;
};

export type BodyCheckReason = 'NO_PERSON' | 'MULTIPLE_PEOPLE' | 'NOT_FULL_BODY';

export type BodyCheckResult = { accepted: true } | { accepted: false; reason: BodyCheckReason };

export const BODY_CHECK_MESSAGES: Record<BodyCheckReason, string> = {
  NO_PERSON: 'No vemos a ninguna persona en la foto. Prueba con otra.',
  MULTIPLE_PEOPLE: 'Sale más de una persona. Necesitamos una foto solo tuya.',
  NOT_FULL_BODY:
    'No se te ve de la cabeza a los pies. Aléjate un poco o pide que te hagan la foto.',
};

function decodedSize(base64: string): number {
  const padding = (base64.match(/=+$/) ?? [''])[0].length;
  return Math.floor(((base64.length - padding) * 3) / 4);
}

export function parseBodyCheckRequest(value: unknown): BodyCheckRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError('INVALID_INPUT', 'Falta la foto que hay que comprobar.');
  }
  const raw = value as Record<string, unknown>;
  if (!BODY_CHECK_MIME_TYPES.includes(raw.mimeType as BodyCheckMimeType)) {
    throw new DomainError('INVALID_INPUT', 'Usa una foto JPG, PNG o WebP.');
  }
  const data = typeof raw.imageBase64 === 'string' ? raw.imageBase64.replace(/\s/g, '') : '';
  if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new DomainError('INVALID_INPUT', 'No hemos podido leer la foto.');
  }
  if (decodedSize(data) > BODY_CHECK_MAX_BYTES) {
    throw new DomainError(
      'PHOTO_TOO_LARGE',
      'La copia para comprobar la foto es demasiado grande.',
    );
  }
  return { imageBase64: data, mimeType: raw.mimeType as BodyCheckMimeType };
}

export function parseBodyCheckVerdict(value: unknown): BodyCheckVerdict {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const count = raw.personCount;
  if (
    typeof count !== 'number' ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > 50 ||
    typeof raw.headVisible !== 'boolean' ||
    typeof raw.feetVisible !== 'boolean'
  ) {
    throw new DomainError(
      'INVALID_AI_RESPONSE',
      'No hemos podido comprobar la foto. Inténtalo de nuevo.',
      true,
    );
  }
  return { personCount: count, headVisible: raw.headVisible, feetVisible: raw.feetVisible };
}

/** One person, head and feet in frame. A selfie fails on feetVisible. */
export function judgeBodyPhoto(verdict: BodyCheckVerdict): BodyCheckResult {
  if (verdict.personCount === 0) return { accepted: false, reason: 'NO_PERSON' };
  if (verdict.personCount > 1) return { accepted: false, reason: 'MULTIPLE_PEOPLE' };
  if (!verdict.headVisible || !verdict.feetVisible) {
    return { accepted: false, reason: 'NOT_FULL_BODY' };
  }
  return { accepted: true };
}

export function parseBodyCheckResult(value: unknown): BodyCheckResult {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  if (raw.accepted === true) return { accepted: true };
  if (
    raw.accepted === false &&
    typeof raw.reason === 'string' &&
    Object.prototype.hasOwnProperty.call(BODY_CHECK_MESSAGES, raw.reason)
  ) {
    return { accepted: false, reason: raw.reason as BodyCheckReason };
  }
  throw new DomainError(
    'INVALID_DATA',
    'No hemos podido comprobar la foto. Inténtalo de nuevo.',
    true,
  );
}
