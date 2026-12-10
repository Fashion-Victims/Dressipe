import { DomainError, parseCity, parseCityQuery, parseWeather } from '../../contracts/weather/index.ts';
import type { CityRef, WeatherRef } from '../../contracts/weather/index.ts';
import type { GeocodingPort, WeatherPort } from '../../contracts/weather/ports.ts';
import { fixtureCities, fixtureWeather, weatherFailure } from './fixtures.ts';

export type WeatherScenario = 'success' | 'empty' | 'error' | 'loading';

export type FixtureWeatherOptions = {
  scenario?: WeatherScenario;
  cities?: CityRef[];
  weather?: WeatherRef;
  delayMs?: number;
};

export type FixtureWeather = GeocodingPort & WeatherPort;

/**
 * Mock puro de geocoding y tiempo. No usa red ni claves API: sirve para construir
 * y probar C en aislamiento. El adaptador real vive en openMeteo.ts.
 */
export function createFixtureWeather(options: FixtureWeatherOptions = {}): FixtureWeather {
  const scenario = options.scenario ?? 'success';
  const cities = (options.cities ?? fixtureCities).map((city) => structuredClone(city));
  const weather = structuredClone(options.weather ?? fixtureWeather);

  async function wait(): Promise<void> {
    if (scenario !== 'loading') return;
    await new Promise((resolve) => setTimeout(resolve, options.delayMs ?? 25));
  }

  function guard(): void {
    if (scenario === 'error') {
      throw new DomainError(weatherFailure.code, weatherFailure.message, weatherFailure.retryable);
    }
  }

  return {
    async searchCities(query) {
      guard();
      await wait();
      const needle = parseCityQuery(query).toLowerCase();
      if (scenario === 'empty') return [];
      return cities
        .filter((city) => city.name.toLowerCase().includes(needle))
        .slice(0, 8)
        .map((city) => structuredClone(city));
    },

    async getWeather(city) {
      guard();
      await wait();
      const requested = parseCity(city);
      if (scenario === 'empty') {
        throw new DomainError('NOT_FOUND', 'No hay datos de tiempo para esta ciudad.');
      }
      return parseWeather({ ...weather, city: requested }, requested);
    },
  };
}
