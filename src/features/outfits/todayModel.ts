import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';
import type { GarmentRef, OutfitRef } from '../../contracts/outfits/index.ts';
import { dateLocale, t } from '../../i18n/translate.ts';
import { weatherText } from '../../i18n/weather.ts';

type GarmentLike = {
  id: string;
  status: string;
  archived?: boolean;
};

export type TodayWeatherState =
  | { status: 'no-city' }
  | { status: 'loading' }
  | { status: 'ready'; weather: WeatherRef; source: 'live' | 'cache'; fetchedAt: string }
  | { status: 'error'; message: string; fallback?: { weather: WeatherRef; fetchedAt: string } };

export type TodayStats = {
  outfits: number;
  totalWears: number;
  mostWorn?: { outfit: OutfitRef; count: number };
};

export function greetingForHour(hour: number): string {
  if (hour < 12) return t('Buenos días');
  if (hour < 20) return t('Buenas tardes');
  return t('Buenas noches');
}

export function formatObservedAt(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat(dateLocale(), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function weatherSummary(weather: WeatherRef): string {
  return weatherText(weather);
}

export function cityLabel(city: CityRef | null | undefined): string | null {
  if (!city?.name) return null;
  return city.countryCode ? `${city.name}, ${city.countryCode}` : city.name;
}

export function computeTodayStats(outfits: OutfitRef[]): TodayStats {
  const totalWears = outfits.reduce((sum, outfit) => sum + Math.max(0, outfit.wornCount ?? 0), 0);
  let mostWorn: TodayStats['mostWorn'];
  for (const outfit of outfits) {
    const count = Math.max(0, outfit.wornCount ?? 0);
    if (count <= 0) continue;
    if (!mostWorn || count > mostWorn.count) mostWorn = { outfit, count };
  }
  return { outfits: outfits.length, totalWears, ...(mostWorn ? { mostWorn } : {}) };
}

export function pickLastLook(outfits: OutfitRef[]): OutfitRef | null {
  if (outfits.length === 0) return null;
  const worn = outfits
    .filter((outfit) => (outfit.wornCount ?? 0) > 0)
    .sort((a, b) => (b.wornCount ?? 0) - (a.wornCount ?? 0) || a.id.localeCompare(b.id));
  return worn[0] ?? outfits[0] ?? null;
}

export function visibleGarmentCount(garments: GarmentLike[]): number {
  return garments.filter((garment) => garment.status === 'ready' && garment.archived !== true).length;
}

export function outfitCoverGarmentId(outfit: OutfitRef | null): string | null {
  return outfit?.garmentIds[0] ?? null;
}

/**
 * Prendas listas que aún no aparecen en ningún outfit: el «Olvidado en tu
 * armario» de la maqueta y la cifra de prendas redescubiertas del portada.
 */
export function forgottenGarments(garments: GarmentRef[], outfits: OutfitRef[]): GarmentRef[] {
  const used = new Set(outfits.flatMap((outfit) => outfit.garmentIds));
  return garments.filter(
    (garment) =>
      garment.status === 'ready' &&
      garment.archived !== true &&
      !used.has(garment.id),
  );
}
