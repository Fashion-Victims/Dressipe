// «Hoy» rebuilt to match the Stitch mockup `today/code.html` (23/12, after the real demo):
// greeting + «Hoy» + avatar, 7/5 bento row, big «¿Qué me pongo hoy?» button, «Olvidado en tu
// armario», «Último look guardado» and «Impacto real» kept at the end. Tab bar unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import { createFixtureWeather } from '../../src/lib/weather/mock.ts';
import { createWeatherService } from '../../src/lib/weather/service.ts';
import { loadTodayData } from '../../src/features/outfits/useTodayScreen.ts';
import { latestLookFromLookbook } from '../../src/integration/todayLook.ts';

const read = (path) => plainSource(readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8'));
const user = 'demo-user-001';
const garment = (id, imagePath) => ({
  id,
  userId: user,
  imagePath,
  category: 'top',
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
      return { userId: user, name: 'Nayeli', city: null, avatarUri: 'https://signed/avatar.jpg' };
    },
    async listOutfits() {
      return [
        {
          id: 'o1',
          userId: user,
          garmentIds: ['g1'],
          occasion: 'casual',
          explanation: '',
          wornCount: 1,
        },
      ];
    },
    async listGarments() {
      return [
        garment('g1', user + '/used.jpg'),
        garment('g2', user + '/forgotten.jpg'),
        garment('g3', 'https://cdn/x.jpg'),
      ];
    },
    ...overrides,
  };
}

test('forgotten garments with a Storage path get a signed image; displayable ones are left alone', async () => {
  const asked = [];
  const data = await loadTodayData(
    deps({
      resolveGarmentImage: async (g) => {
        asked.push(g.id);
        return 'https://signed/' + g.id;
      },
    }),
  );
  assert.deepEqual(data.garmentImages, { g2: 'https://signed/g2' });
  assert.ok(asked.includes('g2') && !asked.includes('g3'));
  assert.equal(data.profile.avatarUri, 'https://signed/avatar.jpg');
  assert.deepEqual((await loadTodayData(deps())).garmentImages, {}, 'no resolver, no signing');
});

test('the latest look keeps its saved date for «Guardado hace…»', async () => {
  const look = await latestLookFromLookbook({
    listLooks: async () => [
      {
        id: 'l1',
        name: 'Prueba 1',
        createdAt: '2026-12-23T18:41:00Z',
        garmentIds: ['g1'],
        imagePaths: [],
        assets: [{ bucket: 'tryon-images', path: 'u/a.jpg' }],
      },
    ],
    resolveAsset: async () => 'https://signed/a.jpg',
  });
  assert.equal(look.createdAt, '2026-12-23T18:41:00Z');
});

test('savedAgoLabel and the occasion-free subtitle (pure helpers in the screen file)', () => {
  const screen = read('features/outfits/TodayScreen.tsx');
  assert.match(screen, /'Guardado hoy'/);
  assert.match(screen, /'Guardado ayer'/);
  assert.match(screen, /t\('Guardado hace \{days\} días', \{ days \}\)/);
  assert.match(screen, /outfitSubtitle\(outfit, outfit\.garmentIds\.length, false\)/);
});

test('the screen follows the Stitch structure in order', () => {
  const screen = read('features/outfits/TodayScreen.tsx');
  const order = [
    '<Greeting',
    '<WeatherCard',
    '<RediscoveredCard',
    '<PrimaryAction',
    '<ForgottenSection',
    '<LastLookCard',
    '<StatCard',
  ].map((tag) => screen.indexOf(tag, screen.indexOf('export function TodayScreenView')));
  assert.ok(
    order.every((position) => position > 0),
    'all sections are rendered',
  );
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    order,
    'sections keep the mockup order',
  );
  assert.match(screen, />Hoy<\/AppText>/);
  assert.match(screen, /bentoWeather: \{ flex: 7/);
  assert.match(screen, /bentoStat: \{ flex: 5/);
  assert.match(screen, /'Último look guardado'|title="Último look guardado"/);
  assert.match(screen, /Prueba lista/);
  assert.match(screen, /accessibilityLabel="Abrir perfil"/);
  assert.doesNotMatch(screen, /minWidth: 260/, 'cards no longer stack on a phone');
});

test('«Hoy» has no top bar (avatar lives in the screen) and the tab bar keeps its 5 tabs', () => {
  const layout = read('app/(tabs)/_layout.tsx');
  assert.match(
    layout,
    /TAB_HEADER_SCREENS = \['today', 'wardrobe', 'what-to-wear', 'inspiration', 'lookbook'\]/,
  );
  assert.match(
    layout,
    /if \(TAB_HEADER_SCREENS\.includes\(tab\.name\)\) \{[^}]*options\.headerShown = false;/,
  );
  for (const name of ['today', 'wardrobe', 'what-to-wear', 'inspiration', 'lookbook']) {
    assert.match(layout, new RegExp("name: '" + name + "'"));
  }
});

test('Figma details: Material icons, concave heart cutout, garment popover and carousel dots', () => {
  const screen = read('features/outfits/TodayScreen.tsx');
  for (const icon of [
    'weather-partly-cloudy',
    'name="eco"',
    "'auto-awesome'",
    'name="favorite"',
    'name="arrow-forward"',
  ]) {
    assert.ok(screen.includes(icon), icon);
  }
  assert.match(
    screen,
    /cutout: \{[^}]*width: 56,[^}]*height: 56,[^}]*borderTopLeftRadius: radius\.card/s,
  );
  assert.match(
    screen,
    /top: -36,\s*left: -36,\s*width: 72,\s*height: 72,\s*borderRadius: 36,\s*borderWidth: 12/,
  );
  assert.match(screen, /function GarmentPopover/);
  assert.match(screen, /pathname: '\/garments\/\[id\]'/);
  assert.match(screen, /accessibilityState=\{\{ expanded: showPopover \}\}/);
  assert.match(screen, /dotActive: \{ width: 12, height: 4/);
});

test('look garments get signed images for the popover thumbnail', async () => {
  const data = await loadTodayData(
    deps({
      latestLook: async () => ({
        id: 'l1',
        name: 'Prueba 1',
        outfitId: 'o1',
        images: [{ garmentId: 'g1', uri: 'https://x/try.jpg' }],
      }),
      resolveGarmentImage: async (g) => 'https://signed/' + g.id,
    }),
  );
  assert.equal(data.garmentImages.g1, 'https://signed/g1');
  assert.equal(data.garmentImages.g2, 'https://signed/g2');
});

test('the last look shows one dot per photo under the image, the active one as a bar', () => {
  const screen = read('features/outfits/TodayScreen.tsx');
  const card = screen.slice(
    screen.indexOf('function LookCarouselCard'),
    screen.indexOf('function LastLookCard'),
  );
  assert.match(card, /<\/HeroFrame>\s*\{\/\*[^*]*\*\/\}\s*<View style=\{styles\.dots\}/);
  assert.match(card, /look\.images\.map\(\(image, position\) => \(\s*<Pressable/);
  assert.match(card, /'Foto ' \+ \(position \+ 1\) \+ ' de ' \+ look\.images\.length/);
  assert.match(card, /index === position \? styles\.dotActive : styles\.dot/);
  assert.match(card, /onPress=\{\(\) => goTo\(position\)\}/);
  assert.match(
    screen,
    /dot: \{ width: 4, height: 4, borderRadius: radius\.full, backgroundColor: colors\.outline \}/,
  );
});
