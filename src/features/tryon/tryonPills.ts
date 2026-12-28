/**
 * Pure try-on screen logic (#25, #24): which garments can be tried on, the pill state of each
 * garment and the 24 h expiry notice. No React, no network.
 */
import { TRYON_PROVIDER_TTL_MS, canTryOn, isTryonCategory } from '../../contracts/tryon/index.ts';
import type { GarmentPoint, TryonGarment, TryonRef } from '../../contracts/tryon/index.ts';
import { t, tWord } from '../../i18n/translate.ts';

export type PillState = 'unavailable' | 'idle' | 'creating' | 'ready' | 'rejected' | 'error';

export type TryonPill = {
  garmentId: string;
  category: string;
  imagePath: string;
  state: PillState;
  /** Latest try-on for this garment, if any. */
  tryon?: TryonRef;
  /** Short Spanish text shown under the pill or in the banner. */
  message?: string;
  /** The user can tap «Reintentar» (a new try-on costs one credit). */
  canRetry: boolean;
};

/** Shown under every result: Clothsy keeps the look, not the exact cut or size. */
export const RESULT_DISCLAIMER =
  'Imagen orientativa creada con IA: el corte y la talla pueden variar.';

export const PILL_MESSAGES: Record<PillState, string> = {
  unavailable: 'No se puede probar',
  idle: 'Sin probar',
  creating: 'Creando…',
  ready: 'Lista',
  rejected: 'Rechazada',
  error: 'No ha funcionado',
};

/** Why a garment cannot be tried on, in Spanish. */
export function unavailableReason(garment: TryonGarment, userId: string): string | undefined {
  if (canTryOn(garment, userId)) return undefined;
  if (garment.userId !== userId) return t('Esta prenda no es tuya.');
  if (!isTryonCategory(garment.category)) {
    return t('El calzado, los bolsos y los accesorios no se pueden probar virtualmente.');
  }
  if (garment.archived) return t('Esta prenda está archivada.');
  if (garment.status !== 'ready') return t('Esta prenda aún se está procesando.');
  return t('Esta prenda no se puede probar virtualmente.');
}

const ERROR_MESSAGES: Record<string, string> = {
  GARMENT_REJECTED:
    'No hemos podido probar esta prenda. Prueba con una foto de la prenda más clara y sin fondo.',
  PERSON_PHOTO_REJECTED: 'Tu foto de cuerpo no sirve para el probador. Cámbiala en tu perfil.',
  GARMENT_NOT_TRYONABLE: 'Esta prenda no se puede probar virtualmente.',
  QUOTA_EXCEEDED: 'Hemos llegado al límite de pruebas virtuales.',
  EXPIRED: 'La prueba ha caducado. Vuelve a crearla.',
  TIMEOUT: 'La prueba está tardando demasiado. Inténtalo de nuevo.',
  PROVIDER_ERROR: 'La prueba virtual no está disponible ahora. Inténtalo más tarde.',
};

export function tryonErrorMessage(code: string | undefined): string {
  return (code && ERROR_MESSAGES[code]) || ERROR_MESSAGES.PROVIDER_ERROR;
}

/** Codes where trying again cannot help (the garment or the photo must change first). */
const FINAL_CODES = new Set(['GARMENT_NOT_TRYONABLE', 'PERSON_PHOTO_REJECTED', 'QUOTA_EXCEEDED']);

function stateOf(tryon: TryonRef): PillState {
  if (tryon.status === 'pending' || tryon.status === 'processing') return 'creating';
  return tryon.status;
}

/**
 * One pill per outfit garment, in outfit order. When a garment has several try-ons
 * (e.g. after a retry) the last one in `tryons` wins.
 */
export function buildPills(
  garments: TryonGarment[],
  tryons: TryonRef[],
  userId: string,
): TryonPill[] {
  const latest = new Map<string, TryonRef>();
  for (const tryon of tryons) latest.set(tryon.garmentId, tryon);

  return garments.map((garment) => {
    const base = {
      garmentId: garment.id,
      category: garment.category,
      imagePath: garment.imagePath,
    };
    const reason = unavailableReason(garment, userId);
    if (reason) return { ...base, state: 'unavailable', message: reason, canRetry: false };

    const tryon = latest.get(garment.id);
    if (!tryon) return { ...base, state: 'idle', message: PILL_MESSAGES.idle, canRetry: false };

    const state = stateOf(tryon);
    const failed = state === 'rejected' || state === 'error';
    return {
      ...base,
      state,
      tryon,
      message: failed ? tryonErrorMessage(tryon.errorCode) : PILL_MESSAGES[state],
      canRetry: failed && !FINAL_CODES.has(tryon.errorCode ?? ''),
    };
  });
}

/** Garments that would be sent with «Probar todo»: tryonable and not ready/creating yet. */
export function garmentsToTry(pills: TryonPill[]): string[] {
  return pills
    .filter((pill) => pill.state === 'idle' || pill.canRetry)
    .map((pill) => pill.garmentId);
}

export function isCreating(pills: TryonPill[]): boolean {
  return pills.some((pill) => pill.state === 'creating');
}

/** Ready pills in outfit order: the result carousel swipes through these. */
export function readyPills(pills: TryonPill[]): TryonPill[] {
  return pills.filter((pill) => pill.state === 'ready');
}

// ---------- Progress and polling ----------

/** Clothsy: «about 30 seconds per item». */
export const TRYON_EXPECTED_MS = 30_000;
export const TRYON_POLL_MS = 2_500;
/** After this, a job still not finished is shown as a retryable timeout. */
export const TRYON_POLL_TIMEOUT_MS = 3 * 60_000;

/**
 * Progress ring value 0–100 for one creating try-on. It moves fast at first and slows down,
 * never reaching 100 until the job is really ready.
 */
export function progressFor(startedAt: number, now: number): number {
  const elapsed = Math.max(0, now - startedAt);
  const value = 95 * (1 - Math.exp(-elapsed / (TRYON_EXPECTED_MS * 0.6)));
  return Math.min(95, Math.round(value));
}

export function pollTimedOut(startedAt: number, now: number): boolean {
  return now - startedAt >= TRYON_POLL_TIMEOUT_MS;
}

// ---------- 24 h expiry notice ----------

export type ExpiryNotice = { hoursLeft: number; message: string };

/**
 * Shown when a ready try-on still lives only at the provider (our copy failed):
 * the image disappears after 24 h and cannot be saved to the lookbook yet.
 */
export function expiryNotice(tryon: TryonRef, now: number): ExpiryNotice | undefined {
  if (tryon.status !== 'ready' || tryon.imagePath || !tryon.previewUrl) return undefined;
  const created = tryon.createdAt ? Date.parse(tryon.createdAt) : NaN;
  const expires = tryon.expiresAt
    ? Date.parse(tryon.expiresAt)
    : Number.isNaN(created)
      ? NaN
      : created + TRYON_PROVIDER_TTL_MS;
  const msLeft = Number.isNaN(expires) ? TRYON_PROVIDER_TTL_MS : expires - now;
  if (msLeft <= 0) {
    return { hoursLeft: 0, message: tryonErrorMessage('EXPIRED') };
  }
  const hoursLeft = Math.max(1, Math.ceil(msLeft / 3_600_000));
  return {
    hoursLeft,
    message:
      t('No hemos podido guardar esta imagen en tu cuenta. Lo seguimos intentando; ') +
      (hoursLeft === 1 ? t('caduca en menos de 1 hora.') : t('caduca en {hours} horas.', { hours: hoursLeft })),
  };
}

// ---------- Labels and hotspots ----------

const CATEGORY_NAMES: Record<string, string> = {
  top: 'Parte de arriba',
  bottom: 'Parte de abajo',
  dress: 'Vestido',
  outerwear: 'Abrigo',
  shoes: 'Calzado',
  bag: 'Bolso',
  accessory: 'Accesorio',
};

export function categoryLabel(category: string): string {
  return tWord(CATEGORY_NAMES[category] ?? 'Prenda');
}

export function garmentLabel(garment: { name?: string; category: string }): string {
  return tWord(garment.name?.trim() ?? '') || categoryLabel(garment.category);
}

/**
 * Approximate hotspot position (% of the image) per category. Clothsy does not say where
 * the garment is, so the dot sits where that kind of garment usually is on a full-body photo.
 */
const HOTSPOTS: Record<string, { top: number; left: number }> = {
  top: { top: 32, left: 50 },
  outerwear: { top: 30, left: 42 },
  dress: { top: 42, left: 50 },
  bottom: { top: 64, left: 48 },
};

export function hotspotFor(category: string): { top: number; left: number } {
  return HOTSPOTS[category] ?? { top: 45, left: 50 };
}

/**
 * Hand-measured centre of each garment in the demo result photo (assets/tryon/tryon-demo.jpeg,
 * 1024×1024): the cardigan's left front panel, not the T-shirt between the panels, and the
 * jeans' left thigh. The demo photo is the same for every garment.
 */
const DEMO_POINTS: Record<string, GarmentPoint> = {
  top: { x: 0.43, y: 0.37 },
  outerwear: { x: 0.43, y: 0.37 },
  dress: { x: 0.43, y: 0.4 },
  bottom: { x: 0.44, y: 0.57 },
};

export function demoGarmentPoint(garment: { category: string }): GarmentPoint | null {
  return DEMO_POINTS[garment.category] ?? null;
}

export type Size = { width: number; height: number };

/**
 * Pixel position of the garment dot inside the stage. The image is drawn with resizeMode
 * "cover" (scaled to fill, centred, overflow cropped), so a point in image fractions is mapped
 * through that scale and offset. Without a located point it uses the category hotspot; points
 * that fall in the cropped area are kept just inside the visible stage.
 */
export function placePoint(
  point: GarmentPoint | null | undefined,
  category: string,
  stage: Size,
  image?: Size | null,
): { left: number; top: number } {
  if (stage.width <= 0 || stage.height <= 0) return { left: 0, top: 0 };
  if (!point) {
    const spot = hotspotFor(category);
    return { left: (spot.left / 100) * stage.width, top: (spot.top / 100) * stage.height };
  }
  let left = point.x * stage.width;
  let top = point.y * stage.height;
  if (image && image.width > 0 && image.height > 0) {
    const scale = Math.max(stage.width / image.width, stage.height / image.height);
    left = (stage.width - image.width * scale) / 2 + point.x * image.width * scale;
    top = (stage.height - image.height * scale) / 2 + point.y * image.height * scale;
  }
  const margin = 24;
  return {
    left: Math.min(Math.max(left, margin), stage.width - margin),
    top: Math.min(Math.max(top, margin), stage.height - margin),
  };
}
