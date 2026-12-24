import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DomainError } from '../../contracts/outfits/index.ts';
import type { GarmentRef, OutfitRef } from '../../contracts/outfits/index.ts';
import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';
import { fixtureCities, fixtureGarments } from './fixtures.ts';
import { createFixtureOutfits } from './mock.ts';
import { createFixtureWeather } from '../../lib/weather/mock.ts';
import {
  computeTodayStats,
  forgottenGarments,
  outfitCoverGarmentId,
  pickLastLook,
  type TodayWeatherState,
} from './todayModel.ts';
import { isDisplayableImagePath } from './outfitDetailModel.ts';

export type TodayProfile = {
  userId: string;
  name?: string;
  city: CityRef | null;
  /** Foto de perfil ya resuelta (URL firmada en live); sin ella se muestra la inicial. */
  avatarUri?: string;
};

/**
 * Último look guardado en el lookbook (D), ya con las imágenes resueltas. Lo compone
 * `src/integration/todayRuntime.ts`: C no importa a D.
 */
export type TodayLook = {
  id: string;
  name: string;
  outfitId?: string;
  /** Fecha de guardado, para «Guardado hace…». */
  createdAt?: string;
  images: { garmentId: string; uri: string }[];
};

export type TodayData = {
  profile: TodayProfile | null;
  weather: TodayWeatherState;
  outfits: OutfitRef[];
  garments: GarmentRef[];
  stats: ReturnType<typeof computeTodayStats>;
  lastLook: OutfitRef | null;
  /** Imagen firmada de la portada del último outfit cuando `imagePath` es una ruta de Storage. */
  lastLookCover?: string;
  /** Último look del lookbook; `null` si no hay o si D no responde. */
  latestLook: TodayLook | null;
  /** URLs mostrables (firmadas) de las prendas del último look y de las «olvidadas». */
  garmentImages: Record<string, string>;
  wardrobeCount: number;
};

export type TodayState =
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: () => void }
  | {
      status: 'ready';
      data: TodayData;
      retry: () => void;
      /** Recarga sin pasar por «cargando» (al volver a la pestaña). */
      refresh: () => void;
      mode: 'fixture' | 'live';
    };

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
  /** Último look del lookbook (D), compuesto en la capa de integración. */
  latestLook?: () => Promise<TodayLook | null>;
  /** URL mostrable de una prenda cuya imagen es una ruta de Storage (B la firma). */
  resolveGarmentImage?: (garment: GarmentRef) => Promise<string | undefined>;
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
  const lastLook = pickLastLook(outfits);
  const [weather, latestLook, lastLookCover] = await Promise.all([
    loadWeather(deps.weather, profile?.city ?? null),
    deps.latestLook ? deps.latestLook().catch(() => null) : Promise.resolve(null),
    resolveCover(deps, lastLook, garments),
  ]);
  // Fotos de las prendas del último look (tarjeta flotante) y de las «olvidadas».
  const lookIds = new Set(latestLook?.images.map((image) => image.garmentId) ?? []);
  const garmentImages = await resolveGarmentImages(deps, [
    ...garments.filter((garment) => lookIds.has(garment.id)),
    ...forgottenGarments(garments, outfits),
  ]);
  const wardrobeGarments = visibleGarments(garments);
  return {
    profile,
    weather,
    outfits,
    garments,
    stats: computeTodayStats(outfits),
    lastLook,
    ...(lastLookCover ? { lastLookCover } : {}),
    latestLook,
    garmentImages,
    wardrobeCount: wardrobeGarments.length,
  };
}

/** Firma (como mucho 12) fotos de prendas con ruta de Storage; una que falla se omite. */
async function resolveGarmentImages(
  deps: TodayDeps,
  garments: GarmentRef[],
): Promise<Record<string, string>> {
  const resolver = deps.resolveGarmentImage;
  if (!resolver) return {};
  const pending = garments
    .filter((garment) => !isDisplayableImagePath(garment.imagePath))
    .slice(0, 12)
    .map(async (garment) => [garment.id, await resolver(garment).catch(() => undefined)] as const);
  const entries = await Promise.all(pending);
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => !!entry[1]));
}

async function resolveCover(
  deps: TodayDeps,
  outfit: OutfitRef | null,
  garments: GarmentRef[],
): Promise<string | undefined> {
  const coverId = outfitCoverGarmentId(outfit);
  const cover = coverId ? garments.find((garment) => garment.id === coverId) : undefined;
  if (!cover || !deps.resolveGarmentImage || isDisplayableImagePath(cover.imagePath)) return undefined;
  return deps.resolveGarmentImage(cover).catch(() => undefined);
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
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Al volver a «Hoy» (p. ej. tras registrar un uso) se recargan los datos sin mostrar
  // «cargando»; si falla, se mantienen los anteriores.
  const refresh = useCallback(() => {
    void loadTodayData(resolved)
      .then((data) => {
        if (!mounted.current) return;
        setLoaded((current) =>
          current && current.value.status === 'ready'
            ? { version: current.version, value: { status: 'ready', data, mode: resolved.mode } }
            : current,
        );
      })
      .catch(() => undefined);
  }, [resolved]);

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
  return { status: 'ready', data: loaded.value.data, retry, refresh, mode: loaded.value.mode };
}
