import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFixtureWeather } from '../../src/lib/weather/mock.ts';
import { createWeatherService } from '../../src/lib/weather/service.ts';
import { loadTodayData } from '../../src/features/outfits/useTodayScreen.ts';
import { fixtureCities } from '../../src/features/outfits/fixtures.ts';

function deps(overrides = {}) {
  const weatherPort = createFixtureWeather();
  return {
    mode: 'fixture',
    weather: createWeatherService({ geocoding: weatherPort, weather: weatherPort }),
    async loadProfile() {
      return { userId: 'demo-user-001', name: 'Clara', city: fixtureCities[0] };
    },
    async listOutfits() {
      return [{ id: 'o1', userId: 'demo-user-001', garmentIds: ['g1'], occasion: 'Casual', explanation: '', wornCount: 2 }];
    },
    async listGarments() {
      return [{ id: 'g1', userId: 'demo-user-001', imagePath: 'u/g1.png', category: 'top', colors: [], seasons: [], styleTags: [], tryonable: true, status: 'ready', archived: false }];
    },
    ...overrides,
  };
}

test('loadTodayData returns weather, last look and sustainable stats', async () => {
  const data = await loadTodayData(deps());
  assert.equal(data.weather.status, 'ready');
  assert.equal(data.lastLook?.id, 'o1');
  assert.equal(data.stats.totalWears, 2);
  assert.equal(data.wardrobeCount, 1);
});

test('loadTodayData reports no-city state without calling weather as an error', async () => {
  const data = await loadTodayData(deps({ async loadProfile() { return { userId: 'demo-user-001', name: 'Clara', city: null }; } }));
  assert.equal(data.weather.status, 'no-city');
});

test('loadTodayData keeps empty wardrobe as an explicit CTA case', async () => {
  const data = await loadTodayData(deps({ async listGarments() { return []; }, async listOutfits() { return []; } }));
  assert.equal(data.wardrobeCount, 0);
  assert.equal(data.lastLook, null);
  assert.equal(data.stats.totalWears, 0);
});

test('loadTodayData falls back to last cached weather on provider failure', async () => {
  const weatherPort = createFixtureWeather();
  const cache = new Map();
  const now = { t: Date.parse('2026-12-14T10:00:00Z') };
  const weather = {
    async getWeather(city) {
      if (now.t > Date.parse('2026-12-14T10:00:00Z')) throw new Error('down');
      return { ... (await weatherPort.getWeather(city)), observedAt: '2026-12-14T09:00:00Z' };
    },
  };
  const service = createWeatherService({
    geocoding: weatherPort,
    weather,
    now: () => new Date(now.t),
    maxAgeMs: 10 * 60 * 1000,
    cache: { async get(k) { return cache.get(k) ?? null; }, async set(k,v){ cache.set(k,v); } },
  });
  await loadTodayData(deps({ weather: service }));
  now.t = Date.parse('2026-12-14T10:30:00Z');
  const data = await loadTodayData(deps({ weather: service }));
  assert.equal(data.weather.status, 'ready');
  assert.equal(data.weather.source, 'cache');
  assert.equal(data.weather.weather.observedAt, '2026-12-14T09:00:00.000Z');
});

test('loadTodayData only counts the signed-in user outfits and garments', async () => {
  const own = {
    id: 'g1',
    userId: 'demo-user-001',
    imagePath: 'demo-user-001/g1.png',
    category: 'top',
    colors: ['blanco'],
    seasons: [],
    styleTags: [],
    tryonable: true,
    status: 'ready',
  };
  const foreign = { ...own, id: 'g2', userId: 'other-user-002' };
  const data = await loadTodayData(
    deps({
      async listGarments() {
        return [own, foreign];
      },
      async listOutfits() {
        return [
          { id: 'o1', userId: 'demo-user-001', garmentIds: ['g1'], occasion: 'Casual', explanation: '', wornCount: 2 },
          { id: 'o2', userId: 'other-user-002', garmentIds: ['g2'], occasion: 'Fiesta', explanation: '', wornCount: 9 },
        ];
      },
    }),
  );
  assert.deepEqual(
    data.garments.map((garment) => garment.id),
    ['g1'],
  );
  assert.equal(data.wardrobeCount, 1);
  assert.equal(data.stats.outfits, 1);
  assert.equal(data.stats.totalWears, 2);
  assert.equal(data.lastLook?.id, 'o1');
});

test('the portada greets the signed-in user and asks what to wear today', () => {
  const source = readFileSync(
    new URL('../../src/features/outfits/TodayScreen.tsx', import.meta.url),
    'utf8',
  );
  assert.match(source, /¿Qué me pongo hoy\?/);
  // El saludo usa el nombre del perfil, nunca uno fijo.
  assert.match(source, /\{greeting\}\{name \? `, \$\{name\}` : ''\}/);
});
