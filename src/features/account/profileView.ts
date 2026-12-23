import type { ProfileRef } from '../../contracts/account/index.ts';

export function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  const words = local
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'Tu cuenta';
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
}

export function initialsFromEmail(email: string): string {
  const name = displayNameFromEmail(email);
  return name
    .split(' ')
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

export function styleSummary(profile: ProfileRef): string {
  if (profile.styleTags.length === 0) return 'Sin estilo todavía';
  return profile.styleTags.join(' · ');
}

export function citySummary(profile: ProfileRef): string {
  return profile.city?.name ?? 'Sin ciudad todavía';
}

export function preferenceSummary(profile: ProfileRef): string {
  return styleSummary(profile) + ' · ' + citySummary(profile);
}

export function hasBodyPhoto(profile: ProfileRef): boolean {
  return Boolean(profile.bodyPhotoPath);
}

export function bodyPhotoLabel(profile: ProfileRef): string {
  return hasBodyPhoto(profile) ? 'Foto añadida' : 'Añade una foto de cuerpo entero';
}

export const PRIVACY_POINTS: string[] = [
  'Tu armario, tus fotos y tus looks son privados: solo tú puedes verlos.',
  'Usamos IA para etiquetar prendas y proponer combinaciones. Clothsy procesa tu foto solo con tu consentimiento y las imágenes temporales caducan en 24 h.',
  'Debes ser mayor de 18 años. Puedes borrar tu foto o tu cuenta y todos tus datos cuando quieras.',
];

/** Word the user types to confirm account deletion (second confirmation step). */
export const DELETE_CONFIRM_WORD = 'ELIMINAR';

/** Case and surrounding spaces are ignored so mobile autocapitalisation does not block it. */
export function isDeleteConfirmed(input: string): boolean {
  return input.trim().toUpperCase() === DELETE_CONFIRM_WORD;
}

/** Name shown in the profile (and offered to C's greeting): chosen name, else derived from email. */
export function displayNameFor(profile: Pick<ProfileRef, 'displayName'>, email: string): string {
  return profile.displayName || displayNameFromEmail(email);
}

/** Up to two initials from a name, for the avatar placeholder. */
export function avatarInitials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
  return letters || '?';
}

export const AVATAR_SIZE = 512;

/** Centered square crop, then resize to AVATAR_SIZE (never upscaled). */
export function planAvatarCrop(width: number, height: number) {
  const side = Math.max(1, Math.floor(Math.min(width, height)));
  return {
    crop: {
      originX: Math.floor((width - side) / 2),
      originY: Math.floor((height - side) / 2),
      width: side,
      height: side,
    },
    size: Math.min(side, AVATAR_SIZE),
  };
}
