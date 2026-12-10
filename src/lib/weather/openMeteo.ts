import {
  DomainError,
  isRecord,
  parseCity,
  parseCityQuery,
  parseWeather,
} from '../../contracts/weather/index.ts';
import type { CityRef } from '../../contracts/weather/index.ts';
import type { GeocodingPort, WeatherPort } from '../../contracts/weather/ports.ts';

export const OPEN_METEO_GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
export const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

export type OpenMeteoConfig = {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  geocodingUrl?: string;
  forecastUrl?: string;
};

function httpsUrl(value: string, fallback: string): string {
  const url = (value || fallback).trim();
  if (!/^https:\/\//.test(url)) {
    throw new DomainError('CONFIGURATION', 'El proveedor de tiempo requiere HTTPS.');
  }
  return url;
}

async function requestJson(config: OpenMeteoConfig, url: URL): Promise<unknown> {
  const fetcher = config.fetcher ?? fetch;
  let response: Response;
  try {
    response = await fetcher(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(config.timeoutMs ?? 8000),
    });
  } catch {
    throw new DomainError(
      'WEATHER_UNAVAILABLE',
      'El tiempo no está disponible ahora mismo. Inténtalo de nuevo.',
      true,
    );
  }
  if (!response.ok) {
    throw new DomainError(
      response.status === 429 ? 'RATE_LIMITED' : 'WEATHER_UNAVAILABLE',
      'El tiempo no está disponible ahora mismo. Inténtalo de nuevo.',
      response.status === 429 || response.status >= 500,
    );
  }
  try {
    return await response.json();
  } catch {
    throw new DomainError('INVALID_DATA', 'La respuesta del tiempo no es válida.');
  }
}

function toIsoUtc(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value + ':00Z';
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
}

/** Real adapter for geocoding; no API key or shared credential is needed. */
export function createOpenMeteoGeocoding(config: OpenMeteoConfig = {}): GeocodingPort {
  const base = httpsUrl(config.geocodingUrl ?? '', OPEN_METEO_GEOCODING_URL);
  return {
    async searchCities(query) {
      const search = parseCityQuery(query);
      const url = new URL(base);
      url.searchParams.set('name', search);
      url.searchParams.set('count', '8');
      url.searchParams.set('language', 'es');
      url.searchParams.set('format', 'json');
      const body = await requestJson(config, url);
      if (!isRecord(body)) {
        throw new DomainError('INVALID_DATA', 'La respuesta del geocoding no es válida.');
      }
      if (body.results === undefined) return [];
      if (!Array.isArray(body.results)) {
        throw new DomainError('INVALID_DATA', 'La respuesta del geocoding no es válida.');
      }
      const cities: CityRef[] = [];
      for (const item of body.results) {
        if (!isRecord(item)) continue;
        try {
          cities.push(
            parseCity({
              name: item.name,
              latitude: item.latitude,
              longitude: item.longitude,
              countryCode: item.country_code,
            }),
          );
        } catch {
          // Un resultado incompleto no invalida el resto de la búsqueda.
        }
      }
      return cities;
    },
  };
}

/** Real adapter for current weather; returns ISO 8601 UTC as agreed in #1. */
export function createOpenMeteoWeather(config: OpenMeteoConfig = {}): WeatherPort {
  const base = httpsUrl(config.forecastUrl ?? '', OPEN_METEO_FORECAST_URL);
  return {
    async getWeather(city) {
      const requested = parseCity(city);
      const url = new URL(base);
      url.searchParams.set('latitude', String(requested.latitude));
      url.searchParams.set('longitude', String(requested.longitude));
      url.searchParams.set('current', 'temperature_2m,precipitation,weather_code');
      url.searchParams.set('timezone', 'UTC');
      url.searchParams.set('forecast_days', '1');
      const body = await requestJson(config, url);
      if (!isRecord(body) || !isRecord(body.current)) {
        throw new DomainError('INVALID_DATA', 'La respuesta del tiempo no es válida.');
      }
      const observedAt = toIsoUtc(body.current.time);
      if (!observedAt) {
        throw new DomainError('INVALID_DATA', 'La respuesta del tiempo no es válida.');
      }
      return parseWeather(
        {
          city: requested,
          observedAt,
          temperatureC: body.current.temperature_2m,
          precipitationMm: body.current.precipitation,
          weatherCode: body.current.weather_code,
        },
        requested,
      );
    },
  };
}

export function createOpenMeteo(config: OpenMeteoConfig = {}): {
  geocoding: GeocodingPort;
  weather: WeatherPort;
} {
  return {
    geocoding: createOpenMeteoGeocoding(config),
    weather: createOpenMeteoWeather(config),
  };
}
