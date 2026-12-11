// US-03 (#16): pure logic of the "Your try-on photo" onboarding step (step 3 of 3).
// No React and no Expo imports, so it runs under `node --test`. The picker and the image
// compression live in bodyPhotoImage.ts; the screen in BodyPhotoScreen.tsx.
import {
  BODY_CHECK_MESSAGES,
  BODY_PHOTO_MAX_BYTES,
  CONSENT_VERSION,
  DomainError,
  hasValidConsent,
  toFailure,
} from '../../contracts/account/index.ts';
import type {
  BodyCheckRequest,
  BodyPhotoUpload,
  ConsentRef,
  Failure,
  ProfileRef,
} from '../../contracts/account/index.ts';
import type { BodyPhotoCheckPort, ProfilePort } from '../../contracts/account/ports.ts';

export const BODY_PHOTO_NEXT_ROUTE = '/today';
export const BODY_PHOTO_BACK_ROUTE = '/onboarding/style';

/** A full-body photo needs some detail: shorter side and longer side in pixels. */
export const BODY_PHOTO_MIN_SHORT_SIDE = 320;
export const BODY_PHOTO_MIN_LONG_SIDE = 480;
/** Longest side after compression; enough for try-on, far below 4 MB as JPEG. */
export const BODY_PHOTO_MAX_DIMENSION = 2048;
export const BODY_PHOTO_QUALITIES = [0.82, 0.68, 0.52, 0.38] as const;

/** What the camera or the gallery returned, before compression. */
export type PickedPhoto = {
  uri: string;
  width: number;
  height: number;
  mimeType?: string;
  fileSize?: number;
  /** Set by checkPickedPhoto once the full-body check accepted it. */
  verified?: boolean;
};

export type BodyPhotoDraft = {
  adultConfirmed: boolean;
  photoConsent: boolean;
  /** New photo chosen in this visit, not uploaded yet. */
  photo: PickedPhoto | null;
  /** A photo is already stored in the private bucket. */
  hasSavedPhoto: boolean;
};

export const emptyBodyPhotoDraft: BodyPhotoDraft = {
  adultConfirmed: false,
  photoConsent: false,
  photo: null,
  hasSavedPhoto: false,
};

export function bodyPhotoDraftFromProfile(profile: ProfileRef): BodyPhotoDraft {
  const consented = hasValidConsent(profile.consent);
  return {
    adultConfirmed: consented,
    photoConsent: consented,
    photo: null,
    hasSavedPhoto: Boolean(profile.bodyPhotoPath),
  };
}

/** Both boxes are required, as in the mockup: Finish stays disabled until then. */
export function canFinish(draft: BodyPhotoDraft): boolean {
  return draft.adultConfirmed && draft.photoConsent;
}

export type PhotoStatus = 'empty' | 'picked' | 'saved';

export function photoStatus(draft: BodyPhotoDraft): PhotoStatus {
  if (draft.photo) return 'picked';
  return draft.hasSavedPhoto ? 'saved' : 'empty';
}

/**
 * "Foto no válida": not an image, too small or landscape. Size is not checked here,
 * because the compression step brings any valid photo under 4 MB.
 */
export function validatePickedPhoto(photo: PickedPhoto): PickedPhoto {
  if (photo.mimeType && !photo.mimeType.startsWith('image/')) {
    throw new DomainError('INVALID_PHOTO', 'Ese archivo no es una foto. Elige una imagen.');
  }
  const { width, height } = photo;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new DomainError('INVALID_PHOTO', 'No hemos podido leer la foto. Prueba con otra.');
  }
  if (Math.min(width, height) < BODY_PHOTO_MIN_SHORT_SIDE) {
    throw new DomainError(
      'INVALID_PHOTO',
      'La foto es demasiado pequeña. Usa una de al menos ' +
        BODY_PHOTO_MIN_SHORT_SIDE +
        ' × ' +
        BODY_PHOTO_MIN_LONG_SIDE +
        ' píxeles.',
    );
  }
  if (height < width || height < BODY_PHOTO_MIN_LONG_SIDE) {
    throw new DomainError(
      'INVALID_PHOTO',
      'Necesitamos una foto vertical de cuerpo entero. Gira el móvil y vuelve a intentarlo.',
    );
  }
  return photo;
}

/** Resize target that keeps the aspect ratio; null when the photo is already small enough. */
export function planBodyPhotoResize(
  width: number,
  height: number,
  max: number = BODY_PHOTO_MAX_DIMENSION,
): { width: number } | { height: number } | null {
  if (Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

/** Decoded size of a base64 payload (data URL prefix allowed). */
export function base64ByteLength(value: string | undefined): number {
  if (!value) return 0;
  const data = (value.includes(',') ? value.slice(value.indexOf(',') + 1) : value).replace(
    /\s/g,
    '',
  );
  const padding = (data.match(/=+$/) ?? [''])[0].length;
  return Math.max(0, Math.floor(((data.length - padding) * 3) / 4));
}

export function fitsBodyPhotoLimit(sizeBytes: number): boolean {
  return sizeBytes > 0 && sizeBytes <= BODY_PHOTO_MAX_BYTES;
}

export function consentFor(now: Date): ConsentRef {
  return { acceptedAt: now.toISOString(), version: CONSENT_VERSION, adultConfirmed: true };
}

/** Makes the small copy sent to the full-body check (bodyPhotoImage.ts on device). */
export type MakeCheckCopy = (photo: PickedPhoto) => Promise<BodyCheckRequest>;

export type CheckOutcome = { ok: true; photo: PickedPhoto } | { ok: false; failure: Failure };

/**
 * Size rules first, then the full-body check (#19). A rejection is INVALID_PHOTO with the
 * reason in Spanish; a service error stays retryable so the screen can offer "Reintentar".
 */
export async function checkPickedPhoto(
  photo: PickedPhoto,
  checker: BodyPhotoCheckPort,
  makeCopy: MakeCheckCopy,
): Promise<CheckOutcome> {
  try {
    const valid = validatePickedPhoto(photo);
    const verdict = await checker.check(await makeCopy(valid));
    if (!verdict.accepted) {
      return {
        ok: false,
        failure: {
          code: 'INVALID_PHOTO',
          message: BODY_CHECK_MESSAGES[verdict.reason],
          retryable: false,
        },
      };
    }
    return { ok: true, photo: { ...valid, verified: true } };
  } catch (error) {
    return { ok: false, failure: toFailure(error) };
  }
}

/** Compresses a picked photo into an upload (bodyPhotoImage.ts on device, a double in tests). */
export type PreparePhoto = (photo: PickedPhoto) => Promise<BodyPhotoUpload>;

export type FinishOutcome =
  | { ok: true; next: string; profile: ProfileRef }
  | { ok: false; failure: Failure; profile: ProfileRef | null };

/**
 * Saves the consent first (the upload needs it), then the photo if there is a new one.
 * If the upload fails the consent stays saved, so "Reintentar" only repeats the upload.
 */
export async function finishBodyPhoto(
  profile: ProfilePort,
  draft: BodyPhotoDraft,
  prepare: PreparePhoto,
  now: () => Date = () => new Date(),
): Promise<FinishOutcome> {
  if (!canFinish(draft)) {
    return {
      ok: false,
      profile: null,
      failure: {
        code: 'CONSENT_REQUIRED',
        message: 'Marca las dos casillas para terminar.',
        retryable: false,
      },
    };
  }
  let current: ProfileRef | null = null;
  try {
    current = await profile.getProfile();
    if (!hasValidConsent(current.consent)) {
      current = await profile.updateProfile({ consent: consentFor(now()) });
    }
    if (draft.photo) {
      if (!draft.photo.verified) {
        throw new DomainError(
          'PHOTO_NOT_CHECKED',
          'Todavía no hemos comprobado la foto. Vuelve a elegirla.',
        );
      }
      const upload = await prepare(validatePickedPhoto(draft.photo));
      current = await profile.uploadBodyPhoto(upload);
    }
    return { ok: true, next: BODY_PHOTO_NEXT_ROUTE, profile: current };
  } catch (error) {
    return { ok: false, failure: toFailure(error), profile: current };
  }
}

export type RemoveOutcome = { ok: true; profile: ProfileRef } | { ok: false; failure: Failure };

/** "Borrar foto": removes the stored file and clears profiles.body_photo_path. */
export async function removeBodyPhoto(profile: ProfilePort): Promise<RemoveOutcome> {
  try {
    return { ok: true, profile: await profile.deleteBodyPhoto() };
  } catch (error) {
    return { ok: false, failure: toFailure(error) };
  }
}
