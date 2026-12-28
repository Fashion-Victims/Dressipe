import type { LookRef } from '../../contracts/lookbook/index.ts';
import { dateLocale, t } from '../../i18n/translate.ts';

/**
 * Bento grid of the Figma «Lookbook» (1:1495): one tall try-on next to two small outfit cards, then
 * a full-width card. Looks keep their order (newest first) as far as the shapes allow.
 */
export type LookRow =
  | { kind: 'bento'; tall: LookRef; small: [LookRef, LookRef] }
  | { kind: 'pair'; looks: [LookRef, LookRef] }
  | { kind: 'wide'; look: LookRef };

/** A look saved from the virtual try-on: its first image is the person wearing it. */
export function isTryonLook(look: LookRef): boolean {
  return look.assets[0]?.bucket === 'tryon-images';
}

export function layoutLooks(looks: LookRef[]): LookRow[] {
  const rows: LookRow[] = [];
  let rest = [...looks];
  while (rest.length) {
    const next = rest.slice(0, 3);
    const tryons = next.filter(isTryonLook);
    const outfits = next.filter((look) => !isTryonLook(look));
    if (tryons.length === 1 && outfits.length === 2) {
      rows.push({ kind: 'bento', tall: tryons[0], small: [outfits[0], outfits[1]] });
      rest = rest.slice(3);
      if (rest.length && !isTryonLook(rest[0])) {
        rows.push({ kind: 'wide', look: rest[0] });
        rest = rest.slice(1);
      }
    } else if (rest.length >= 2) {
      rows.push({ kind: 'pair', looks: [rest[0], rest[1]] });
      rest = rest.slice(2);
    } else {
      rows.push({ kind: 'wide', look: rest[0] });
      rest = [];
    }
  }
  return rows;
}

export const TRYON_HEIGHT = 248;
export const COLLAGE_GAP = 6;

/**
 * Fixed height of each garment photo. Next to a try-on, the collage is as tall as its photo. Never
 * use flexGrow here: images sized in % inside a growing box overflow the card on Android/iOS.
 */
export function collageTileHeight(rows: number, besideTryon: boolean): number {
  return besideTryon ? (TRYON_HEIGHT - COLLAGE_GAP * (rows - 1)) / rows : 64;
}

/** Different garments used in the looks saved this month (highlight card). */
export function garmentsThisMonth(looks: LookRef[], now: Date): number {
  const current = looks.filter((look) => {
    const date = new Date(look.createdAt);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
  return new Set(current.flatMap((look) => look.garmentIds)).size;
}

export function piecesLabel(count: number): string {
  return t(count === 1 ? '{count} prenda' : '{count} prendas', { count });
}

/** «4 dic»; the year is added only when it is not the current one. */
export function lookDate(createdAt: string, now: Date): string {
  const date = new Date(createdAt);
  const year = date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' as const };
  return date.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', ...year });
}
