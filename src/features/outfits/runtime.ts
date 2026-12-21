import type { GarmentCatalogPort, SessionSource } from '../../contracts/outfits/ports.ts';
import type { GeocodingPort, WeatherPort } from '../../contracts/weather/ports.ts';
import { fixtureCities } from '../../lib/weather/fixtures.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';
import { createOpenMeteo } from '../../lib/weather/openMeteo.ts';
import { createSupabaseOutfits, type OutfitListPort } from './api.ts';
import { fixtureGarments } from './fixtures.ts';
import { createFixtureOutfits } from './mock.ts';

export type OutfitsMode = 'fixture' | 'live';

export type OutfitsDependencies = {
  session: SessionSource;
  /** Optional B adapter; in live mode C falls back to RLS-protected reads. */
  garments?: GarmentCatalogPort;
};

export type OutfitsRuntime = {
  mode: OutfitsMode;
  /** `OutfitsPort` + la lectura `listOutfits` que consume la portada «Hoy». */
  outfits: OutfitListPort;
  weather: WeatherPort;
  geocoding: GeocodingPort;
};

/**
 * Cambia fixture/live sin tocar las pantallas: ambas ramas implementan OutfitsPort
 * y los mismos puertos de tiempo.
 */
export function createOutfitsRuntime(
  env: Record<string, string | undefined>,
  dependencies: OutfitsDependencies,
): OutfitsRuntime {
  if (env.EXPO_PUBLIC_OUTFITS_MODE !== 'live') {
    const weather = createFixtureWeather();
    return {
      mode: 'fixture',
      outfits: createFixtureOutfits({
        garments: fixtureGarments,
        weather,
        city: fixtureCities[0],
      }),
      weather,
      geocoding: weather,
    };
  }

  const openMeteo = createOpenMeteo();
  return {
    mode: 'live',
    outfits: createSupabaseOutfits({
      url: env.EXPO_PUBLIC_SUPABASE_URL ?? '',
      publishableKey: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      session: dependencies.session,
      garments: dependencies.garments,
      weather: openMeteo.weather,
    }),
    weather: openMeteo.weather,
    geocoding: openMeteo.geocoding,
  };
}
