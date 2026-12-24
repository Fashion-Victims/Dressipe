import {
  CATEGORY_LABELS,
  DEFAULT_SUGGESTION_LIMIT,
  isGarmentAvailable,
  MAX_GARMENTS_PER_OUTFIT,
} from '../../contracts/outfits/index.ts';
import type { GarmentRef, OutfitSuggestion } from '../../contracts/outfits/index.ts';
import {
  DEFAULT_MOOD,
  DEFAULT_OCCASION,
  MOOD_OPTIONS,
  OCCASION_OPTIONS,
} from './whatToWearModel.ts';
import { t, tWord } from '../../i18n/translate.ts';

/** US-10.3: la pantalla de propuestas muestra como máximo 3 looks. */
export const MAX_PROPOSALS = DEFAULT_SUGGESTION_LIMIT;

export type SelectorOption = { value: string; label: string };

export type SuggestionParams = {
  occasion?: string | string[] | null;
  mood?: string | string[] | null;
};

export type InsufficientReason = 'empty' | 'missing-base' | 'no-combinations';

export type SuggestionSource = 'engine' | 'fallback';

export type SuggestionGarmentView = {
  id: string;
  category: GarmentRef['category'];
  label: string;
  colors: string[];
  imagePath?: string;
};

export type SuggestionCard = {
  key: string;
  index: number;
  title: string;
  occasion: string;
  mood: string;
  explanation: string;
  garmentIds: string[];
  garments: SuggestionGarmentView[];
};

export function firstParam(value: string | string[] | null | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? raw : undefined;
}

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function matchOption(
  options: SelectorOption[],
  raw: string | undefined,
  fallback: SelectorOption,
): SelectorOption {
  const key = raw ? normalizeKey(raw) : '';
  if (!key) return fallback;
  const match = options.find(
    (option) => normalizeKey(option.value) === key || normalizeKey(option.label) === key,
  );
  return match ?? fallback;
}

const FALLBACK_OCCASION: SelectorOption =
  OCCASION_OPTIONS.find((option) => option.value === DEFAULT_OCCASION) ?? {
    value: DEFAULT_OCCASION,
    label: 'Casual',
  };
const FALLBACK_MOOD: SelectorOption =
  MOOD_OPTIONS.find((option) => option.value === DEFAULT_MOOD) ?? {
    value: DEFAULT_MOOD,
    label: 'Cómodo',
  };

/** Acepta el valor del chip (`casual`) o la etiqueta (`Casual`); lo desconocido cae al valor por defecto. */
export function resolveOccasion(value?: string | string[] | null): SelectorOption {
  return matchOption(OCCASION_OPTIONS, firstParam(value), FALLBACK_OCCASION);
}

export function resolveMood(value?: string | string[] | null): SelectorOption {
  return matchOption(MOOD_OPTIONS, firstParam(value), FALLBACK_MOOD);
}

function availableGarmentIndex(
  garments: GarmentRef[],
  userId?: string,
): Map<string, GarmentRef> {
  const index = new Map<string, GarmentRef>();
  for (const garment of garments) {
    if (userId !== undefined && garment.userId !== userId) continue;
    if (!isGarmentAvailable(garment)) continue;
    index.set(garment.id, garment);
  }
  return index;
}

export function suggestionSignature(suggestion: Pick<OutfitSuggestion, 'garmentIds'>): string {
  return [...suggestion.garmentIds].sort().join('|');
}

export function sameSuggestionSet(a: OutfitSuggestion[], b: OutfitSuggestion[]): boolean {
  const left = a.map(suggestionSignature).sort();
  const right = b.map(suggestionSignature).sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/**
 * Solo se muestran propuestas formadas por prendas propias, listas y no archivadas.
 * Cualquier sugerencia con una prenda ajena, archivada, pendiente o desconocida se descarta.
 */
export function normalizeSuggestions(
  raw: OutfitSuggestion[] | null | undefined,
  garments: GarmentRef[],
  options: { limit?: number; userId?: string } = {},
): OutfitSuggestion[] {
  if (!Array.isArray(raw)) return [];
  const limit = Math.max(1, Math.min(options.limit ?? MAX_PROPOSALS, MAX_PROPOSALS));
  const available = availableGarmentIndex(garments, options.userId);
  const seen = new Set<string>();
  const result: OutfitSuggestion[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    if (!Array.isArray(item.garmentIds) || item.garmentIds.length === 0) continue;
    if (item.garmentIds.length > MAX_GARMENTS_PER_OUTFIT) continue;
    if (!item.garmentIds.every((id) => typeof id === 'string' && available.has(id))) continue;
    if (new Set(item.garmentIds).size !== item.garmentIds.length) continue;
    const signature = suggestionSignature(item);
    if (seen.has(signature)) continue;
    seen.add(signature);

    const occasion =
      typeof item.occasion === 'string' && item.occasion.trim() ? item.occasion.trim() : 'Casual';
    const explanation =
      typeof item.explanation === 'string' && item.explanation.trim()
        ? item.explanation.trim()
        : '';
    result.push({
      occasion,
      explanation,
      garmentIds: [...item.garmentIds],
    });
    if (result.length >= limit) break;
  }
  return result;
}

export function rotateSuggestions<T>(list: T[], offset: number): T[] {
  if (list.length <= 1 || offset <= 0) return [...list];
  const shift = offset % list.length;
  return [...list.slice(shift), ...list.slice(0, shift)];
}

/**
 * Al regenerar, el motor determinista puede devolver exactamente las mismas propuestas.
 * En ese caso se rota el orden para ofrecer otra primera opción sin inventar prendas.
 */
export function mergeRegenerated(
  previous: OutfitSuggestion[],
  next: OutfitSuggestion[],
  round: number,
): OutfitSuggestion[] {
  if (previous.length > 0 && sameSuggestionSet(previous, next)) {
    return rotateSuggestions(next, round);
  }
  return next;
}

export function isDisplayableImagePath(path: string | undefined): boolean {
  if (typeof path !== 'string') return false;
  return /^(https?:|data:|file:|blob:|\/)/i.test(path.trim());
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Título corto tipo «Look 1 · Blanco y azul» a partir de los colores de las prendas. */
export function lookTitle(index: number, garments: Pick<GarmentRef, 'colors'>[]): string {
  const colors: string[] = [];
  for (const garment of garments) {
    for (const color of garment.colors ?? []) {
      const trimmed = color.trim();
      if (!trimmed) continue;
      if (colors.some((item) => normalizeKey(item) === normalizeKey(trimmed))) continue;
      colors.push(trimmed);
      if (colors.length === 2) break;
    }
    if (colors.length === 2) break;
  }
  const base = 'Look ' + (index + 1);
  if (colors.length === 0) return base;
  return (
    base +
    ' · ' +
    colors
      .map(tWord)
      .map((color, position) => (position === 0 ? capitalize(color) : color.toLowerCase()))
      .join(t(' y '))
  );
}

function garmentView(garment: GarmentRef): SuggestionGarmentView {
  const view: SuggestionGarmentView = {
    id: garment.id,
    category: garment.category,
    label: tWord(CATEGORY_LABELS[garment.category]),
    colors: [...(garment.colors ?? [])],
  };
  if (garment.imagePath) view.imagePath = garment.imagePath;
  return view;
}

export function buildSuggestionCards(
  suggestions: OutfitSuggestion[],
  garments: GarmentRef[],
  context: { occasionLabel: string; moodLabel: string; userId?: string },
): SuggestionCard[] {
  const available = availableGarmentIndex(garments, context.userId);
  const cards: SuggestionCard[] = [];
  for (const suggestion of suggestions) {
    const pieces: GarmentRef[] = [];
    let valid = true;
    for (const id of suggestion.garmentIds) {
      const garment = available.get(id);
      if (!garment) {
        valid = false;
        break;
      }
      pieces.push(garment);
    }
    if (!valid || pieces.length === 0) continue;
    const index = cards.length;
    const explanation =
      suggestion.explanation.trim() ||
      t('Para ') + tWord(context.occasionLabel) + ': ' +
        pieces.map((piece) => tWord(CATEGORY_LABELS[piece.category])).join(', ') + '.';
    cards.push({
      key: suggestionSignature(suggestion) || 'look-' + (index + 1),
      index,
      title: lookTitle(index, pieces),
      occasion: tWord(context.occasionLabel),
      mood: tWord(context.moodLabel),
      explanation,
      garmentIds: pieces.map((piece) => piece.id),
      garments: pieces.map(garmentView),
    });
    if (cards.length >= MAX_PROPOSALS) break;
  }
  return cards;
}

export function insufficientCopy(
  reason: InsufficientReason,
  message?: string | null,
): { title: string; message: string } {
  if (reason === 'empty') {
    return {
      title: t('Armario vacío'),
      message:
        message?.trim() ||
        t('Tu armario está vacío. Añade prendas para poder generar propuestas.'),
    };
  }
  if (reason === 'missing-base') {
    return {
      title: t('Faltan prendas para combinar'),
      message:
        message?.trim() ||
        t('Te faltan prendas base para combinar. Añade una parte de arriba y una parte de abajo, o un vestido.'),
    };
  }
  return {
    title: t('No hay suficientes prendas para formar 3 looks'),
    message:
      message?.trim() ||
      t('No hay suficientes prendas para formar tres looks. Añade más prendas a tu armario y vuelve a intentarlo.'),
  };
}
