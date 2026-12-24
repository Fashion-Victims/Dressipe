import { tWord } from '../../i18n/translate.ts';
import { CATEGORIES, CATEGORY_LABELS, isGarmentVisible } from '../../contracts/wardrobe/index.ts';
import type { Category, GarmentFilter, GarmentRef } from '../../contracts/wardrobe/index.ts';

export type GarmentFacets = {
  categories: Category[];
  colors: string[];
  seasons: string[];
};

function normalize(value: string): string {
  return value
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function matchesQuery(garment: GarmentRef, query: string): boolean {
  const needle = normalize(query);
  const haystack = normalize(
    [
      garment.name ?? '',
      garment.category,
      ...garment.colors,
      ...garment.seasons,
      ...garment.styleTags,
      // The words shown on screen, when the app is in English.
      ...[garment.name ?? '', CATEGORY_LABELS[garment.category], ...garment.colors, ...garment.seasons, ...garment.styleTags].map(tWord),
    ].join(' '),
  );
  return haystack.includes(needle);
}

export function filterGarments(garments: GarmentRef[], filter: GarmentFilter = {}): GarmentRef[] {
  const query = filter.query?.trim();
  return garments.filter((garment) => {
    if (!isGarmentVisible(garment)) return false;
    if (filter.category !== undefined && garment.category !== filter.category) return false;
    if (filter.colors && filter.colors.length > 0) {
      if (!garment.colors.some((color) => filter.colors!.includes(color))) return false;
    }
    if (filter.seasons && filter.seasons.length > 0) {
      if (!garment.seasons.some((season) => filter.seasons!.includes(season))) return false;
    }
    if (query && query.length > 0 && !matchesQuery(garment, query)) return false;
    return true;
  });
}

function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es'));
}

export function deriveFacets(garments: GarmentRef[]): GarmentFacets {
  const visible = garments.filter(isGarmentVisible);
  const present = new Set(visible.map((garment) => garment.category));
  return {
    categories: CATEGORIES.filter((category) => present.has(category)),
    colors: uniqueSorted(visible.flatMap((garment) => garment.colors)),
    seasons: uniqueSorted(visible.flatMap((garment) => garment.seasons)),
  };
}

export function toggleInList(values: string[] | undefined, value: string): string[] {
  const current = values ?? [];
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
}

export function activeFilterCount(filter: GarmentFilter): number {
  return (
    (filter.category ? 1 : 0) +
    (filter.colors?.length ?? 0) +
    (filter.seasons?.length ?? 0) +
    (filter.query && filter.query.trim() ? 1 : 0)
  );
}

export function hasActiveFilters(filter: GarmentFilter): boolean {
  return activeFilterCount(filter) > 0;
}
