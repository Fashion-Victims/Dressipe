import { useCallback, useEffect, useMemo, useState } from 'react';
import { DomainError } from '../../contracts/outfits/index.ts';
import type { GarmentRef, OutfitRef } from '../../contracts/outfits/index.ts';
import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';
import { fixtureCities, fixtureGarments } from './fixtures.ts';
import { createFixtureOutfits } from './mock.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';
import { computeTodayStats, pickLastLook, type TodayWeatherState } from './todayModel.ts';

export type TodayProfile = {
  userId: string;
  name?: string;
  city: CityRef | null;
};

export type TodayData = {
  profile: TodayProfile | null;
  weather: TodayWeatherState;
  outfits: OutfitRef[];
  garments: GarmentRef[];
  stats: ReturnType<typeof computeTodayStats>;
  lastLook: OutfitRef | null;
  wardrobeCount: number;
};

export type TodayState =
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: () => void }
  | { status: 'ready'; data: TodayData; retry: () => void; mode: 'fixture' | 'live' };

type WeatherSnapshotLike = { weather: WeatherRef; source: 'live' | 'cache'; fetchedAt: string };

export type WeatherSource = {
  getWeather(city: CityRef): Promise<WeatherSnapshotLike | WeatherRef>;
  getLastWeather?: (city: CityRef) => Promise<{ weather: WeatherRef; fetchedAt: string; source?: 'cache' | 'live' } | null>;
};

export type TodayDeps = {
  loadProfile: () => Promise<TodayProfile | null>;
  listOutfits: () => Promise<OutfitRef[]>;
  listGarments: () => Promise<GarmentRef[]>;
  weather: WeatherSource;
  mode: 'fixture' | 'live';
};

function toMessage(error: unknown): string {
  if (error instanceof DomainError) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return 'No se ha podido cargar la portada. Inténtalo de nuevo.';
}

function visibleGarments(garments: GarmentRef[]): GarmentRef[] {
  return garments.filter((garment) => garment.status === 'ready' && garment.archived !== true);
}

function isSnapshot(value: unknown): value is WeatherSnapshotLike {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'weather' in (value as object) &&
      'fetchedAt' in (value as object) &&
      'source' in (value as object),
  );
}

/**
 * Datos offline de la portada: solo para pruebas y llamadas sin dependencias.
 * La ruta `app/(tabs)/today.tsx` inyecta `createTodayDeps()` (sesión, perfil y
 * armario reales), que es lo que se ve en pantalla.
 */
export function createFixtureTodayDeps(overrides: Partial<TodayDeps> = {}): TodayDeps {
  const weatherPort = createFixtureWeather();
  return {
    mode: 'fixture',
    weather: weatherPort,
    async loadProfile() {
      return { userId: 'demo-user-001', name: 'Clara', city: fixtureCities[0] ?? null };
    },
    async listOutfits() {
      const outfits = createFixtureOutfits({ garments: fixtureGarments, weather: weatherPort, city: fixtureCities[0] });
      return outfits.snapshot();
    },
    async listGarments() {
      return fixtureGarments.map((garment) => ({ ...garment }));
    },
    ...overrides,
  };
}

async function loadWeather(weather: WeatherSource, city: CityRef | null): Promise<TodayWeatherState> {
  if (!city) return { status: 'no-city' };
  try {
    const value = await weather.getWeather(city);
    if (isSnapshot(value)) {
      return { status: 'ready', weather: value.weather, source: value.source, fetchedAt: value.fetchedAt };
    }
    return { status: 'ready', weather: value, source: 'live', fetchedAt: value.observedAt };
  } catch (error) {
    const fallback = weather.getLastWeather ? await weather.getLastWeather(city).catch(() => null) : null;
    return {
      status: 'error',
      message: toMessage(error),
      ...(fallback ? { fallback: { weather: fallback.weather, fetchedAt: fallback.fetchedAt } } : {}),
    };
  }
}

export async function loadTodayData(deps: TodayDeps): Promise<TodayData> {
  const [profile, allOutfits, allGarments] = await Promise.all([
    deps.loadProfile(),
    deps.listOutfits(),
    deps.listGarments(),
  ]);
  // Los dobles pueden devolver datos de otros usuarios: la portada solo cuenta los propios.
  const outfits = profile
    ? allOutfits.filter((outfit) => outfit.userId === profile.userId)
    : allOutfits;
  const garments = profile
    ? allGarments.filter((garment) => garment.userId === profile.userId)
    : allGarments;
  const weather = await loadWeather(deps.weather, profile?.city ?? null);
  const wardrobeGarments = visibleGarments(garments);
  return {
    profile,
    weather,
    outfits,
    garments,
    stats: computeTodayStats(outfits),
    lastLook: pickLastLook(outfits),
    wardrobeCount: wardrobeGarments.length,
  };
}

type LoadedState =
  | { status: 'ready'; data: TodayData; mode: 'fixture' | 'live' }
  | { status: 'error'; message: string };

export function useTodayScreen(deps?: TodayDeps): TodayState {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<{ version: number; value: LoadedState } | null>(null);
  const resolved = useMemo(() => deps ?? createFixtureTodayDeps(), [deps]);
  const retry = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    void loadTodayData(resolved)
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
