import type { GarmentRef } from '../../contracts/outfits/index.ts';
import { isGarmentAvailable } from '../../contracts/outfits/index.ts';
import { describeWeather, isCold, isRainy, isWarm, weatherLabel } from '../../contracts/weather/index.ts';
import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';

export type WardrobeReadiness = {
  totalReady: number;
  hasMinimum: boolean;
  missing: ('top-or-dress' | 'bottom-or-dress' | 'shoes')[];
  message: string | null;
};

const MIN_READY = 3;

function hasCategory(garments: GarmentRef[], category: GarmentRef['category']): boolean {
  return garments.some((garment) => garment.category === category);
}

/**
 * #48: valida la lista de ejemplo de `GarmentRef[]` sin depender del CRUD del
 * armario (bloque B). Solo cuentan las prendas listas y no archivadas.
 */
export function validateWardrobeForSuggestions(garments: GarmentRef[]): WardrobeReadiness {
  const ready = garments.filter(isGarmentAvailable);
  const hasDress = hasCategory(ready, 'dress');
  const hasTop = hasCategory(ready, 'top');
  const hasBottom = hasCategory(ready, 'bottom');
  const hasShoes = hasCategory(ready, 'shoes');

  const missing: WardrobeReadiness['missing'] = [];
  if (!hasDress && !hasTop) missing.push('top-or-dress');
  if (!hasDress && !hasBottom) missing.push('bottom-or-dress');
  if (!hasShoes) missing.push('shoes');

  if (ready.length === 0) {
    return {
      totalReady: 0,
      hasMinimum: false,
      missing,
      message: 'Tu armario está vacío. Añade prendas para poder generar propuestas.',
    };
  }

  if (!hasMinimumCombination(hasDress, hasTop, hasBottom)) {
    return {
      totalReady: ready.length,
      hasMinimum: false,
      missing,
      message:
        'Te faltan prendas base para combinar. Añade una parte de arriba y una parte de abajo, o un vestido.',
    };
  }

  if (ready.length < MIN_READY || missing.length > 0) {
    const detail = missing.includes('shoes')
      ? ' Tienes pocas prendas; añadir calzado mejorará las propuestas.'
      : ' Tienes pocas prendas; cuantas más añadas, mejores serán las propuestas.';
    return {
      totalReady: ready.length,
      hasMinimum: true,
      missing,
      message: `Tienes ${ready.length} ${ready.length === 1 ? 'prenda lista' : 'prendas listas'}.${detail}`,
    };
  }

  return { totalReady: ready.length, hasMinimum: true, missing: [], message: null };
}

function hasMinimumCombination(hasDress: boolean, hasTop: boolean, hasBottom: boolean): boolean {
  return hasDress || (hasTop && hasBottom);
}

/**
 * Distinct looks the wardrobe allows: each top + bottom pair, plus each dress. Shoes,
 * outerwear and accessories complete a look but do not make a new one, so one top, one
 * bottom and one pair of shoes give a single look.
 */
export function possibleLookCount(garments: GarmentRef[]): number {
  const ready = garments.filter(isGarmentAvailable);
  const count = (category: GarmentRef['category']) =>
    ready.filter((garment) => garment.category === category).length;
  return count('top') * count('bottom') + count('dress');
}

/** Button copy on «¿Qué me pongo?»: never promises more looks than the wardrobe allows. */
export function generateLooksLabel(possible: number, max = 3): string {
  const looks = Math.min(Math.max(possible, 1), max);
  return looks === 1 ? 'Generar 1 look' : 'Generar ' + looks + ' looks';
}

/** Shown when every possible combination is already on screen. */
export function allLooksShownCopy(possible: number): string {
  return (
    (possible === 1
      ? 'Con tus prendas solo hay 1 combinación posible.'
      : 'Con tus prendas solo hay ' + possible + ' combinaciones posibles.') +
    ' Añade más prendas para ver más looks.'
  );
}

/** Carga de propuestas: nunca promete más looks de los que el armario permite. */
export function creatingLooksCopy(looks: number): string {
  return looks === 1 ? 'Creando tu look…' : 'Creando tus ' + looks + ' looks…';
}

export const OCCASION_OPTIONS: { value: string; label: string }[] = [
  { value: 'trabajo', label: 'Trabajo' },
  { value: 'cita', label: 'Cita' },
  { value: 'casual', label: 'Casual' },
  { value: 'fiesta', label: 'Fiesta' },
  { value: 'deporte', label: 'Deporte' },
];

export const MOOD_OPTIONS: { value: string; label: string }[] = [
  { value: 'comodo', label: 'Cómodo' },
  { value: 'audaz', label: 'Audaz' },
  { value: 'elegante', label: 'Elegante' },
];

export const DEFAULT_OCCASION = 'casual';
export const DEFAULT_MOOD = 'comodo';

export function formatObservedAt(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function weatherSummary(weather: WeatherRef): string {
  return describeWeather(weather);
}

export function weatherTitle(weather: WeatherRef): string {
  return weatherLabel(weather.weatherCode);
}

export function weatherAdvice(weather: WeatherRef): string {
  if (isRainy(weather)) return 'Lleva una capa impermeable';
  if (isCold(weather)) return 'Abrígate con capas ligeras';
  if (isWarm(weather)) return 'Elige telas ligeras y transpirables';
  return 'Capas ligeras recomendadas';
}

export function weatherIcon(weather: WeatherRef): 'sunny' | 'rainy' | 'cloudy' {
  if (isRainy(weather)) return 'rainy';
  if (isWarm(weather) && !isCold(weather)) return 'sunny';
  return 'cloudy';
}

export function cityLabel(city: CityRef | null | undefined): string | null {
  if (!city?.name) return null;
  return city.countryCode ? `${city.name}, ${city.countryCode}` : city.name;
}
