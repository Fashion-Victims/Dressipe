// US-02 (#13): catalogue for the "Tu estilo" onboarding screen. Ids are stored in
// profiles.style_tags and profiles.favorite_colors; labels are only for the UI.
// No React Native imports: this file runs under `node --test`.

export const STYLE_OPTIONS = [
  { id: 'casual', label: 'Casual' },
  { id: 'classic', label: 'Clásico' },
  { id: 'sporty', label: 'Deportivo' },
  { id: 'boho', label: 'Boho' },
  { id: 'minimal', label: 'Minimal', hint: 'Líneas limpias y tonos neutros' },
] as const;
export type StyleId = (typeof STYLE_OPTIONS)[number]['id'];

export const FAVORITE_COLOR_OPTIONS = [
  { id: 'charcoal', label: 'Carbón', swatch: '#1E2A2B' },
  { id: 'sage', label: 'Salvia', swatch: '#8FC658' },
  { id: 'indigo', label: 'Índigo', swatch: '#626EA9' },
  { id: 'rose', label: 'Rosa', swatch: '#C06378' },
  { id: 'sun', label: 'Sol', swatch: '#EDE35B' },
] as const;
export type FavoriteColorId = (typeof FAVORITE_COLOR_OPTIONS)[number]['id'];

const STYLE_IDS: readonly string[] = STYLE_OPTIONS.map((option) => option.id);
const COLOR_IDS: readonly string[] = FAVORITE_COLOR_OPTIONS.map((option) => option.id);

export function isStyleId(value: unknown): value is StyleId {
  return typeof value === 'string' && STYLE_IDS.includes(value);
}

export function isFavoriteColorId(value: unknown): value is FavoriteColorId {
  return typeof value === 'string' && COLOR_IDS.includes(value);
}

/** Adds or removes an id, keeping the catalogue order so saved data is stable. */
export function toggleOption<T extends string>(
  selected: readonly T[],
  id: T,
  order: readonly string[],
): T[] {
  const next = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
  return next.sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

export const STYLE_ORDER = STYLE_IDS;
export const COLOR_ORDER = COLOR_IDS;
