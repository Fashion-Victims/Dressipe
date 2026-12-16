import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFixtureWhatToWearDeps,
  loadWhatToWearData,
} from '../../src/features/outfits/useWhatToWear.ts';
import { fixtureWeather } from '../../src/lib/weather/fixtures.ts';

test('loads weather automatically and ignores other users garments', async () => {
  const deps = createFixtureWhatToWearDeps();
  const data = await loadWhatToWearData(deps);

  assert.equal(data.profile?.userId, 'demo-user-001');
  assert.equal(data.weather.status, 'ready');
  if (data.weather.status !== 'ready') return;
  assert.equal(data.weather.weather.temperatureC, fixtureWeather.temperatureC);
  assert.ok(data.weather.fetchedAt);
  assert.equal(data.garments.every((garment) => garment.userId === 'demo-user-001'), true);
  assert.equal(data.readiness.hasMinimum, true);
  assert.equal(
    data.readiness.totalReady,
    data.garments.filter((garment) => garment.status === 'ready' && garment.archived !== true).length,
  );
});

test('reports a clear state when the profile has no city', async () => {
  const deps = createFixtureWhatToWearDeps({
    loadProfile: async () => ({ userId: 'demo-user-001', city: null }),
  });
  const data = await loadWhatToWearData(deps);

  assert.deepEqual(data.weather, { status: 'no-city' });
  assert.equal(data.readiness.hasMinimum, true);
});

test('weather failure keeps last valid data as fallback', async () => {
  const deps = createFixtureWhatToWearDeps({
    getWeather: async () => {
      throw new Error('sin conexión');
    },
    getLastWeather: async () => ({
      weather: fixtureWeather,
      source: 'cache',
      fetchedAt: '2026-12-16T09:00:00Z',
    }),
  });
  const data = await loadWhatToWearData(deps);

  assert.equal(data.weather.status, 'error');
  if (data.weather.status !== 'error') return;
  assert.equal(data.weather.message, 'sin conexión');
  assert.equal(data.weather.fallback?.weather.temperatureC, fixtureWeather.temperatureC);
  assert.equal(data.weather.fallback?.fetchedAt, '2026-12-16T09:00:00Z');
});

test('weather failure without fallback is non-blocking for the wardrobe state', async () => {
  const deps = createFixtureWhatToWearDeps({
    getWeather: async () => {
      throw new Error('sin conexión');
    },
    getLastWeather: async () => null,
  });
  const data = await loadWhatToWearData(deps);

  assert.equal(data.weather.status, 'error');
  if (data.weather.status !== 'error') return;
  assert.equal(data.weather.fallback, undefined);
  assert.equal(data.readiness.hasMinimum, true);
});

test('profile or garment failures propagate to the screen loader', async () => {
  const deps = createFixtureWhatToWearDeps({
    loadProfile: async () => {
      throw new Error('perfil no disponible');
    },
  });

  await assert.rejects(() => loadWhatToWearData(deps), /perfil no disponible/);
});
