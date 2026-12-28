import { CATEGORY_LABELS, isGarmentAvailable } from '../../contracts/outfits/index.ts';
import type { GarmentRef, OutfitSuggestion } from '../../contracts/outfits/index.ts';
import { isCold, isRainy, isWarm } from '../../contracts/weather/index.ts';
import { t, tWord } from '../../i18n/translate.ts';
import { weatherText } from '../../i18n/weather.ts';
import type { WeatherRef } from '../../contracts/weather/index.ts';

export type SuggestInput = {
  garments: GarmentRef[];
  occasion: string;
  weather?: WeatherRef;
  limit?: number;
};

const OCCASION_TAGS: Record<string, string[]> = {
  casual: ['casual', 'diario', 'basico'],
  trabajo: ['trabajo', 'formal', 'elegante'],
  formal: ['formal', 'elegante'],
  fiesta: ['fiesta', 'elegante'],
  deporte: ['deporte', 'casual'],
  viaje: ['casual', 'diario', 'abrigo'],
};

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function tagsFor(occasion: string): string[] {
  const key = normalize(occasion);
  return OCCASION_TAGS[key] ?? [key];
}

function score(garment: GarmentRef, occasion: string, weather?: WeatherRef): number {
  const tags = new Set(garment.styleTags.map(normalize));
  let value = 0;
  for (const tag of tagsFor(occasion)) {
    if (tags.has(tag)) value += 4;
  }
  const seasons = new Set(garment.seasons.map(normalize));
  if (weather) {
    if (isCold(weather)) {
      if (garment.category === 'outerwear') value += 5;
      if (seasons.has('invierno')) value += 2;
      if (seasons.has('verano')) value -= 2;
    }
    if (isWarm(weather)) {
      if (seasons.has('verano')) value += 2;
      if (seasons.has('invierno')) value -= 1;
      if (garment.category === 'outerwear') value -= 4;
    }
    if (isRainy(weather)) {
      if (garment.category === 'outerwear') value += 3;
      if (garment.category === 'shoes') value += 1;
    }
  }
  if (garment.category === 'dress' && normalize(occasion) === 'fiesta') value += 4;
  if (garment.category === 'dress' && normalize(occasion) === 'trabajo') value -= 1;
  if (garment.tryonable) value += 0.25;
  return value;
}

function byScore(garments: GarmentRef[], occasion: string, weather?: WeatherRef): GarmentRef[] {
  return [...garments].sort((a, b) => {
    const difference = score(b, occasion, weather) - score(a, occasion, weather);
    return difference !== 0 ? difference : a.id.localeCompare(b.id);
  });
}

function pickBest(
  garments: GarmentRef[],
  category: GarmentRef['category'],
  used: Set<string>,
  occasion: string,
  weather?: WeatherRef,
): GarmentRef | undefined {
  return byScore(
    garments.filter((item) => item.category === category && !used.has(item.id)),
    occasion,
    weather,
  )[0];
}

function pickComplement(
  garments: GarmentRef[],
  used: Set<string>,
  occasion: string,
  weather?: WeatherRef,
): GarmentRef | undefined {
  return byScore(
    garments.filter(
      (item) => (item.category === 'bag' || item.category === 'accessory') && !used.has(item.id),
    ),
    occasion,
    weather,
  )[0];
}

function needsOuterwear(weather?: WeatherRef): boolean {
  if (!weather) return true;
  return isCold(weather) || isRainy(weather);
}

function buildExplanation(
  occasion: string,
  garments: GarmentRef[],
  weather?: WeatherRef,
): string {
  const values = {
    occasion: tWord(occasion),
    garments: garments.map((item) => tWord(CATEGORY_LABELS[item.category])).join(', '),
  };
  if (weather) {
    return t('Para {occasion} con {weather}: {garments}.', {
      ...values,
      weather: weatherText(weather),
    });
  }
  return t(
    'Para {occasion} sin datos de tiempo; propuesta basada en la ocasión y tu armario: {garments}.',
    values,
  );
}

function signature(garments: GarmentRef[]): string {
  return garments
    .map((item) => item.id)
    .sort()
    .join('|');
}

/**
 * Motor determinista y puro: no llama a un LLM ni a ningún proveedor.
 * Si no hay tiempo, lo dice explícitamente en lugar de inventarlo.
 */
export function suggestOutfits(input: SuggestInput): OutfitSuggestion[] {
  const available = input.garments.filter(isGarmentAvailable);
  const limit = Math.max(1, Math.min(input.limit ?? 3, 5));
  const weather = input.weather;
  const tops = byScore(
    available.filter((item) => item.category === 'top'),
    input.occasion,
    weather,
  ).slice(0, 3);
  const bottoms = byScore(
    available.filter((item) => item.category === 'bottom'),
    input.occasion,
    weather,
  ).slice(0, 3);
  const dresses = byScore(
    available.filter((item) => item.category === 'dress'),
    input.occasion,
    weather,
  ).slice(0, 3);

  const bases: GarmentRef[][] = [];
  if (normalize(input.occasion) === 'fiesta' && dresses.length > 0) {
    bases.push(...dresses.map((dress) => [dress]));
  } else {
    for (const top of tops) {
      for (const bottom of bottoms) bases.push([top, bottom]);
    }
    for (const dress of dresses) bases.push([dress]);
  }

  const seen = new Set<string>();
  const suggestions: { suggestion: OutfitSuggestion; score: number }[] = [];
  for (const base of bases) {
    const used = new Set(base.map((item) => item.id));
    const pieces = [...base];
    if (needsOuterwear(weather)) {
      const outerwear = pickBest(available, 'outerwear', used, input.occasion, weather);
      if (outerwear) {
        pieces.push(outerwear);
        used.add(outerwear.id);
      }
    }
    const shoes = pickBest(available, 'shoes', used, input.occasion, weather);
    if (shoes) {
      pieces.push(shoes);
      used.add(shoes.id);
    }
    const complement = pickComplement(available, used, input.occasion, weather);
    if (complement) pieces.push(complement);

    const key = signature(pieces);
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      suggestion: {
        occasion: input.occasion,
        explanation: buildExplanation(input.occasion, pieces, weather),
        garmentIds: pieces.map((item) => item.id),
      },
      score: pieces.reduce((total, item) => total + score(item, input.occasion, weather), 0),
    });
  }

  return suggestions
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.suggestion);
}
