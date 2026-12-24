// Live demo (23/12): «Último look» showed a shirt icon instead of the saved look, and after
// registering a use «Hoy» still said «0 usos registrados» (the tab never reloaded).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFixtureWeather } from '../../src/lib/weather/mock.ts';
import { createWeatherService } from '../../src/lib/weather/service.ts';
import { loadTodayData } from '../../src/features/outfits/useTodayScreen.ts';
import { latestLookFromLookbook } from '../../src/integration/todayLook.ts';

const user = 'demo-user-001';
const garment = (id, category, imagePath) => ({
  id,
  userId: user,
  imagePath,
  category,
  colors: [],
  seasons: [],
  styleTags: [],
  tryonable: true,
  status: 'ready',
  archived: false,
});

function deps(overrides = {}) {
  const weatherPort = createFixtureWeather();
  return {
    mode: 'live',
    weather: createWeatherService({ geocoding: weatherPort, weather: weatherPort }),
    async loadProfile() {
      return { userId: user, name: 'Nayeli', city: null };
    },
    async listOutfits() {
      return [{ id: 'o1', userId: user, garmentIds: ['g1', 'g2'], occasion: 'Casual', explanation: '', wornCount: 1 }];
    },
    async listGarments() {
      return [garment('g1', 'top', user + '/shirt.jpg'), garment('g2', 'bottom', user + '/skirt.jpg')];
    },
    ...overrides,
  };
}

test('loadTodayData passes the latest lookbook look and survives a lookbook failure', async () => {
  const look = { id: 'l1', name: 'Prueba 1', outfitId: 'o1', images: [{ garmentId: 'g1', uri: 'https://x/1.jpg' }] };
  const data = await loadTodayData(deps({ latestLook: async () => look }));
  assert.deepEqual(data.latestLook, look);
  assert.equal(data.stats.totalWears, 1);

  const failing = await loadTodayData(deps({ latestLook: async () => { throw new Error('D down'); } }));
  assert.equal(failing.latestLook, null);
  assert.equal((await loadTodayData(deps())).latestLook, null, 'fixture deps have no lookbook');
});

test('the last outfit cover is signed when imagePath is a Storage path', async () => {
  const asked = [];
  const data = await loadTodayData(
    deps({
      resolveGarmentImage: async (g) => {
        asked.push(g.imagePath);
        return 'https://signed/' + g.id;
      },
    }),
  );
  assert.deepEqual(asked, [user + '/shirt.jpg']);
  assert.equal(data.lastLookCover, 'https://signed/g1');

  const broken = await loadTodayData(deps({ resolveGarmentImage: async () => { throw new Error('x'); } }));
  assert.equal(broken.lastLookCover, undefined);
});

test('reloading picks up a newly registered use (what refresh() calls)', async () => {
  let worn = 0;
  const live = deps({
    async listOutfits() {
      return [{ id: 'o1', userId: user, garmentIds: ['g1'], occasion: 'Casual', explanation: '', wornCount: worn }];
    },
  });
  assert.equal((await loadTodayData(live)).stats.totalWears, 0);
  worn = 1;
  assert.equal((await loadTodayData(live)).stats.totalWears, 1);
});

test('latestLookFromLookbook takes the newest look and resolves one image per try-on', async () => {
  const looks = [
    { id: 'old', name: 'Antiguo', createdAt: '2026-12-20T10:00:00Z', garmentIds: ['g9'], imagePaths: [], assets: [{ bucket: 'tryon-images', path: 'u/old.jpg' }] },
    {
      id: 'l1',
      name: 'Prueba 1',
      outfitId: 'o1',
      createdAt: '2026-12-23T18:41:00Z',
      garmentIds: ['g1', 'g2'],
      imagePaths: [],
      assets: [
        { bucket: 'tryon-images', path: 'u/shirt.jpg' },
        { bucket: 'tryon-images', path: 'u/broken.jpg' },
      ],
    },
  ];
  const look = await latestLookFromLookbook({
    listLooks: async () => looks,
    resolveAsset: async (asset) => {
      if (asset.path.includes('broken')) throw new Error('expired');
      return 'https://signed/' + asset.path;
    },
  });
  assert.equal(look.id, 'l1');
  assert.equal(look.outfitId, 'o1');
  assert.deepEqual(look.images, [{ garmentId: 'g1', uri: 'https://signed/u/shirt.jpg' }]);
  assert.equal(await latestLookFromLookbook({ listLooks: async () => [], resolveAsset: async () => '' }), null);
});

test('«Hoy» reloads on focus and the card shows the look carousel with its uses', () => {
  const read = (path) => readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');
  const route = read('app/(tabs)/today.tsx');
  assert.match(route, /useFocusEffect/);
  assert.match(route, /refresh\.current\?\.\(\)/);
  const screen = read('features/outfits/TodayScreen.tsx');
  assert.match(screen, /function LookCarouselCard/);
  assert.match(screen, /pagingEnabled/);
  assert.match(screen, /look\.outfitId \? data\.outfits\.find/);
  assert.match(screen, /pathname: '\/lookbook\/\[id\]'/);
  assert.match(screen, /data\.lastLookCover/);
});
