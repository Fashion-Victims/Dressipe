import { DomainError, parseCity, parseWeather } from '../../contracts/weather/index.ts';
import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';
import type { GeocodingPort, WeatherPort } from '../../contracts/weather/ports.ts';

export type WeatherSnapshot = {
  weather: WeatherRef;
  source: 'live' | 'cache';
  fetchedAt: string;
};

type CacheEntry = { weather: WeatherRef; fetchedAt: string };

export type WeatherCacheStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
};

export function createMemoryWeatherCache(): WeatherCacheStore {
  const map = new Map<string, string>();
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async set(key, value) {
      map.set(key, value);
    },
  };
}

function roundCoord(value: number): string {
  // Coarse rounding avoids persisting a precise location in the cache key.
  return value.toFixed(2);
}

export function weatherCacheKey(city: CityRef): string {
  return `weather:v1:${roundCoord(city.latitude)}:${roundCoord(city.longitude)}`;
}

export type WeatherService = {
  searchCities(query: string): Promise<CityRef[]>;
  getWeather(city: CityRef): Promise<WeatherSnapshot>;
  getLastWeather(city: CityRef): Promise<WeatherSnapshot | null>;
};

export type WeatherServiceOptions = {
  geocoding: GeocodingPort;
  weather: WeatherPort;
  cache?: WeatherCacheStore;
  now?: () => Date;
  maxAgeMs?: number;
};

const DEFAULT_MAX_AGE_MS = 30 * 60 * 1000;

function parseCacheEntry(raw: string | null): CacheEntry | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    if (typeof record.fetchedAt !== 'string' || !Number.isFinite(Date.parse(record.fetchedAt))) {
      return null;
    }
    return {
      weather: parseWeather(record.weather),
      fetchedAt: new Date(record.fetchedAt).toISOString(),
    };
  } catch {
    return null;
  }
}

export function createWeatherService(options: WeatherServiceOptions): WeatherService {
  const cache = options.cache ?? createMemoryWeatherCache();
  const now = options.now ?? (() => new Date());
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_MAX_AGE_MS;

  async function readCache(city: CityRef): Promise<CacheEntry | null> {
    return parseCacheEntry(await cache.get(weatherCacheKey(city)));
  }

  async function writeCache(city: CityRef, weather: WeatherRef): Promise<void> {
    const entry: CacheEntry = { weather, fetchedAt: now().toISOString() };
    await cache.set(weatherCacheKey(city), JSON.stringify(entry));
  }

  return {
    async searchCities(query) {
      return options.geocoding.searchCities(query);
    },

    async getWeather(city) {
      const requested = parseCity(city);
      const cached = await readCache(requested);
      const age = cached ? now().getTime() - Date.parse(cached.fetchedAt) : Infinity;
      if (cached && age <= maxAgeMs) {
        return { weather: { ...cached.weather, city: requested }, source: 'cache', fetchedAt: cached.fetchedAt };
      }
      try {
        const weather = await options.weather.getWeather(requested);
        await writeCache(requested, weather).catch(() => undefined);
        return { weather, source: 'live', fetchedAt: now().toISOString() };
      } catch (error) {
        if (cached) {
          return { weather: { ...cached.weather, city: requested }, source: 'cache', fetchedAt: cached.fetchedAt };
        }
        throw error;
      }
    },

    async getLastWeather(city) {
      const requested = parseCity(city);
      const cached = await readCache(requested);
      if (!cached) return null;
      return { weather: { ...cached.weather, city: requested }, source: 'cache', fetchedAt: cached.fetchedAt };
    },
  };
}

export function isWeatherUnavailable(error: unknown): boolean {
  return (
    error instanceof DomainError &&
    ['WEATHER_UNAVAILABLE', 'RATE_LIMITED', 'NETWORK', 'UNAVAILABLE'].includes(error.code)
  );
}
