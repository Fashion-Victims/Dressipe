import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFixtureWeather,
  createMemoryWeatherCache,
  createOpenMeteoGeocoding,
  createOpenMeteoWeather,
  createWeatherService,
  weatherCacheKey,
} from '../../src/lib/weather/index.ts';
import { fixtureCities, fixtureWeather } from '../../src/lib/weather/fixtures.ts';
import { DomainError } from '../../src/contracts/weather/index.ts';

const barcelona = fixtureCities[0];

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('weather service caches live weather by rounded location and reuses fresh cache', async () => {
  let calls = 0;
  const weather = {
    async getWeather(city) {
      calls += 1;
      return { ...fixtureWeather, city };
    },
  };
  const service = createWeatherService({
    geocoding: createFixtureWeather(),
    weather,
    now: () => new Date('2026-12-14T10:00:00Z'),
  });

  const first = await service.getWeather(barcelona);
  const second = await service.getWeather({ ...barcelona, name: 'Barcelona centro' });

  assert.equal(first.source, 'live');
  assert.equal(second.source, 'cache');
  assert.equal(calls, 1);
  assert.equal(second.weather.city.name, 'Barcelona centro');
  assert.equal(weatherCacheKey(barcelona), 'weather:v1:41.39:2.17');
});

test('weather service falls back to last cached weather on provider failure', async () => {
  let fail = false;
  let calls = 0;
  let now = new Date('2026-12-14T10:35:00Z');
  const service = createWeatherService({
    geocoding: createFixtureWeather(),
    weather: {
      async getWeather(city) {
        calls += 1;
        if (fail) throw new DomainError('WEATHER_UNAVAILABLE', 'sin tiempo', true);
        return { ...fixtureWeather, city, observedAt: '2026-12-14T09:00:00Z' };
      },
    },
    now: () => now,
    maxAgeMs: 10 * 60 * 1000,
  });

  const live = await service.getWeather(barcelona);
  fail = true;
  now = new Date('2026-12-14T11:06:00Z');
  const fallback = await service.getWeather(barcelona);

  assert.equal(live.source, 'live');
  assert.equal(fallback.source, 'cache');
  assert.equal(calls, 2, 'The expired cache must attempt the provider before falling back');
  assert.equal(fallback.fetchedAt, live.fetchedAt);
  assert.equal(fallback.weather.observedAt, '2026-12-14T09:00:00.000Z');
});

test('weather service exposes last cached weather for manual fallback UI', async () => {
  const cache = createMemoryWeatherCache();
  const service = createWeatherService({
    geocoding: createFixtureWeather(),
    weather: {
      async getWeather() {
        throw new DomainError('WEATHER_UNAVAILABLE', 'sin tiempo', true);
      },
    },
    cache,
  });
  assert.equal(await service.getLastWeather(barcelona), null);
  await cache.set(weatherCacheKey(barcelona), JSON.stringify({
    weather: { ...fixtureWeather, city: barcelona },
    fetchedAt: '2026-12-14T08:00:00Z',
  }));
  const cached = await service.getLastWeather(barcelona);
  assert.equal(cached?.source, 'cache');
  assert.equal(cached?.weather.city.name, 'Barcelona');
});

test('weather service surfaces provider errors when there is no cache', async () => {
  const service = createWeatherService({
    geocoding: createFixtureWeather(),
    weather: {
      async getWeather() {
        throw new DomainError('NETWORK', 'sin red', true);
      },
    },
  });
  await assert.rejects(() => service.getWeather(barcelona), /sin red/);
});

test('searchCities passes through and keeps no-result as empty array', async () => {
  let seen = '';
  const service = createWeatherService({
    geocoding: { async searchCities(query) { seen = query; return []; } },
    weather: createFixtureWeather(),
  });
  assert.deepEqual(await service.searchCities('zzzz'), []);
  assert.equal(seen, 'zzzz');
});

test('real Open-Meteo adapters still satisfy the weather service ports', async () => {
  const geocoding = createOpenMeteoGeocoding({
    fetcher: async () => json({ results: [{ name: 'Barcelona', latitude: 41.3874, longitude: 2.1686, country_code: 'ES' }] }),
  });
  const weather = createOpenMeteoWeather({
    fetcher: async () => json({ current: { time: '2026-12-14T10:00', temperature_2m: 15.2, precipitation: 0, weather_code: 2 } }),
  });
  const service = createWeatherService({ geocoding, weather, now: () => new Date('2026-12-14T10:00:00Z') });
  const cities = await service.searchCities('Barcelona');
  const snapshot = await service.getWeather(cities[0]);
  assert.equal(cities[0].name, 'Barcelona');
  assert.equal(snapshot.weather.temperatureC, 15.2);
  assert.equal(snapshot.source, 'live');
});
