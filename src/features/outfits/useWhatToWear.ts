import { useCallback, useEffect, useMemo, useState } from 'react';
import { DomainError } from '../../contracts/outfits/index.ts';
import type { GarmentRef } from '../../contracts/outfits/index.ts';
import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';
import { createWeatherService } from '../../lib/weather/index.ts';
import type { WeatherSnapshot } from '../../lib/weather/index.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';
import { fixtureCities, fixtureGarments } from './fixtures.ts';
import { validateWardrobeForSuggestions, type WardrobeReadiness } from './whatToWearModel.ts';

export type WhatToWearProfile = { userId: string; city: CityRef | null };
export type WeatherUiState =
  | { status: 'no-city' }
  | { status: 'loading' }
  | { status: 'ready'; weather: WeatherRef; source: 'live' | 'cache'; fetchedAt: string }
  | { status: 'error'; message: string; fallback?: { weather: WeatherRef; fetchedAt: string } };

export type WhatToWearData = {
  profile: WhatToWearProfile | null;
  weather: WeatherUiState;
  garments: GarmentRef[];
  readiness: WardrobeReadiness;
};

export type WhatToWearDeps = {
  loadProfile: () => Promise<WhatToWearProfile | null>;
  listGarments: () => Promise<GarmentRef[]>;
  getWeather: (city: CityRef) => Promise<WeatherSnapshot>;
  getLastWeather: (city: CityRef) => Promise<WeatherSnapshot | null>;
  mode: 'fixture' | 'live';
};

export type WhatToWearState =
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: () => void }
  | { status: 'ready'; data: WhatToWearData; retry: () => void; mode: 'fixture' | 'live' };

function toMessage(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  return 'No se ha podido cargar la pantalla. Inténtalo de nuevo.';
}

export function createFixtureWhatToWearDeps(overrides: Partial<WhatToWearDeps> = {}): WhatToWearDeps {
  const weather = createWeatherService({ geocoding: createFixtureWeather(), weather: createFixtureWeather() });
  return {
    mode: 'fixture',
    getWeather: (city) => weather.getWeather(city),
    getLastWeather: (city) => weather.getLastWeather(city),
    async loadProfile() {
      return { userId: 'demo-user-001', city: fixtureCities[0] ?? null };
    },
    async listGarments() {
      return fixtureGarments.map((g) => ({ ...g }));
    },
    ...overrides,
  };
}

export async function loadWeatherState(
  deps: Pick<WhatToWearDeps, 'getWeather' | 'getLastWeather'>,
  city: CityRef | null,
): Promise<WeatherUiState> {
  if (!city) return { status: 'no-city' };
  try {
    const snapshot = await deps.getWeather(city);
    return { status: 'ready', weather: snapshot.weather, source: snapshot.source, fetchedAt: snapshot.fetchedAt };
  } catch (error) {
    const fallback = await deps.getLastWeather(city).catch(() => null);
    return {
      status: 'error',
      message: toMessage(error),
      ...(fallback ? { fallback: { weather: fallback.weather, fetchedAt: fallback.fetchedAt } } : {}),
    };
  }
}

export async function loadWhatToWearData(deps: WhatToWearDeps): Promise<WhatToWearData> {
  const [profile, allGarments] = await Promise.all([deps.loadProfile(), deps.listGarments()]);
  // Los dobles pueden devolver prendas de otros usuarios: C solo cuenta las propias.
  const garments = profile
    ? allGarments.filter((garment) => garment.userId === profile.userId)
    : allGarments;
  const weather = await loadWeatherState(deps, profile?.city ?? null);
  return { profile, weather, garments, readiness: validateWardrobeForSuggestions(garments) };
}

export function useWhatToWearScreen(deps?: WhatToWearDeps): WhatToWearState {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<{ version: number; value: { status: 'ready'; data: WhatToWearData; mode: 'fixture' | 'live' } | { status: 'error'; message: string } } | null>(null);
  const resolved = useMemo(() => deps ?? createFixtureWhatToWearDeps(), [deps]);
  const retry = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    void loadWhatToWearData(resolved)
      .then((data) => {
        if (active) setLoaded({ version, value: { status: 'ready', data, mode: resolved.mode } });
      })
      .catch((error) => {
        if (active) setLoaded({ version, value: { status: 'error', message: toMessage(error) } });
      });
    return () => {
      active = false;
    };
  }, [resolved, version]);

  if (!loaded || loaded.version !== version) return { status: 'loading' };
  if (loaded.value.status === 'error') return { status: 'error', message: loaded.value.message, retry };
  return { status: 'ready', data: loaded.value.data, retry, mode: loaded.value.mode };
}
