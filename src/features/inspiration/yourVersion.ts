/** Pure rules of the «Tu versión» screen (Figma GWk0pP2q8E0lZ5l1wbmMY7, 1:1389). */
import { CATEGORY_LABELS } from '../../contracts/wardrobe/index.ts';
import type { GarmentRef, InspirationPiece } from '../../contracts/lookbook/index.ts';
import { getLanguage, tWord } from '../../i18n/translate.ts';

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** The AI names colours freely («crudo», «azul marino»); the wardrobe uses a closed list. */
const COLOR_FAMILIES: Record<string, string[]> = {
  blanco: ['blanco', 'blanca', 'marfil', 'hueso'],
  negro: ['negro', 'negra'],
  azul: ['azul', 'marino', 'celeste', 'denim', 'vaquero', 'turquesa'],
  rosa: ['rosa', 'fucsia', 'coral'],
  beige: ['beige', 'crema', 'crudo', 'arena', 'camel', 'nude'],
  marron: ['marron', 'chocolate', 'tostado', 'cuero'],
  gris: ['gris', 'plateado', 'plata', 'antracita'],
  verde: ['verde', 'oliva', 'caqui', 'salvia'],
  rojo: ['rojo', 'roja', 'granate', 'burdeos'],
  amarillo: ['amarillo', 'amarilla', 'mostaza', 'dorado', 'oro'],
  lila: ['lila', 'morado', 'morada', 'violeta', 'malva', 'lavanda'],
};
const CLOSE_COLORS = ['blanco-beige', 'blanco-gris', 'beige-marron', 'negro-gris', 'rosa-rojo', 'rosa-lila', 'azul-lila'];
const GARMENT_TYPES = [
  ['camiseta', 'top', 'polo', 'tirantes'], ['camisa', 'blusa'], ['jersey', 'sueter', 'sudadera', 'cardigan', 'punto'],
  ['pantalon', 'vaquero', 'jean', 'chino'], ['short', 'bermuda'], ['falda'], ['vestido', 'mono'],
  ['abrigo', 'gabardina', 'trench', 'parka'], ['chaqueta', 'cazadora', 'blazer', 'americana'],
  ['zapatilla', 'deportiva', 'sneaker'], ['bota', 'botin'], ['sandalia'], ['zapato', 'mocasin', 'tacon', 'bailarina'],
  ['bolso', 'tote', 'mochila', 'bandolera'], ['cinturon'], ['gorra', 'gorro', 'sombrero'], ['bufanda', 'panuelo'],
];
const words = (value: string) => normalize(value).split(/[^a-z]+/).filter(Boolean);
const colorFamily = (color: string) => {
  const parts = words(color);
  return Object.keys(COLOR_FAMILIES).find((family) => parts.some((part) => COLOR_FAMILIES[family].includes(part)));
};
function colorScore(reference: string, own: string): number {
  if (normalize(reference) === normalize(own)) return 1;
  const a = colorFamily(reference); const b = colorFamily(own);
  if (!a || !b) return 0;
  if (a === b) return 0.9;
  return CLOSE_COLORS.includes(a + '-' + b) || CLOSE_COLORS.includes(b + '-' + a) ? 0.5 : 0;
}
/** The first garment word names the piece: «Pantalón azul con cinturón» is trousers. */
const garmentType = (value: string) => {
  for (const word of words(value)) {
    const type = GARMENT_TYPES.findIndex((names) => names.some((name) => word === name || word === name + 's' || word === name + 'es'));
    if (type >= 0) return type;
  }
  return -1;
};

/**
 * How much a garment resembles the reference piece, from what the app knows of both: category (45),
 * colour (35) and type of garment in its name (15). Never 100: it is not the same garment.
 */
export function similarity(piece: InspirationPiece, garment: Pick<GarmentRef, 'category' | 'colors' | 'name'>): number {
  if (piece.category !== garment.category) return 0;
  const color = piece.colors.length
    ? piece.colors.reduce((sum, reference) => sum + Math.max(0, ...garment.colors.map((own) => colorScore(reference, own))), 0) / piece.colors.length
    : 0;
  const type = garmentType(piece.description);
  const sameType = type >= 0 && type === garmentType(garment.name ?? '');
  return Math.round(45 + 35 * color + (sameType ? 15 : 0));
}
/** Green dot from this percentage on; blue below. */
export const HIGH_SIMILARITY = 75;

export function garmentTitle(garment: Pick<GarmentRef, 'category' | 'name'>): string {
  return tWord(garment.name?.trim() ?? '') || tWord(CATEGORY_LABELS[garment.category]);
}
/** «Parte de arriba · Blanco»; without repeating the category when it is already the title. */
export function garmentDetail(garment: Pick<GarmentRef, 'category' | 'colors' | 'name'>): string {
  const color = garment.colors.map(tWord).join(', ');
  const parts = garment.name?.trim() ? [tWord(CATEGORY_LABELS[garment.category]), color] : [color];
  return parts.filter(Boolean).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' · ');
}

/** The AI describes the pieces in Spanish; in English the colour and the category are shown. */
export function pieceLabel(piece: InspirationPiece): string {
  if (getLanguage() === 'es') return piece.description;
  const words = [...piece.colors.slice(0, 1), CATEGORY_LABELS[piece.category]].map(tWord);
  const label = words.join(' ').toLowerCase();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export const COLLAGE_HEIGHT = 184;
export const COLLAGE_GAP = 6;
/** Fixed heights (never flexGrow, see lookbookLayout.ts). Up to four garments; the list shows them all. */
export function collageRows<T>(items: T[]): { items: T[]; height: number }[] {
  const shown = items.slice(0, 4);
  const half = (COLLAGE_HEIGHT - COLLAGE_GAP) / 2;
  if (shown.length === 0) return [];
  if (shown.length === 1) return [{ items: shown, height: COLLAGE_HEIGHT }];
  if (shown.length === 2) return shown.map((item) => ({ items: [item], height: half }));
  if (shown.length === 3) return [{ items: shown.slice(0, 1), height: 98 }, { items: shown.slice(1), height: 80 }];
  return [{ items: shown.slice(0, 2), height: half }, { items: shown.slice(2), height: half }];
}
