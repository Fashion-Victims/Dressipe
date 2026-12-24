// QA 24/12 (bloque C, fallo 5): en live `imagePath` es una ruta privada de Storage
// (`<usuario>/<archivo>.jpg`) y las tarjetas mostraban un icono en vez de la foto. La firma
// vive en la capa de integración (C nunca importa a B) y llega a la vista como `uri`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEMO_OUTFIT_ID, fixtureGarments } from '../../src/features/outfits/fixtures.ts';
import { resolveGarmentImages } from '../../src/features/outfits/garmentImages.ts';
import {
  createFixtureSuggestionsDeps,
  loadSuggestionsScreenData,
} from '../../src/features/outfits/useSuggestionsScreen.ts';
import {
  createFixtureOutfitDetailDeps,
  loadOutfitDetailData,
} from '../../src/features/outfits/useOutfitDetail.ts';

const read = (path) => readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');
const USER = 'demo-user-001';

const garment = (id, imagePath) => ({
  ...structuredClone(fixtureGarments[0]),
  id,
  userId: USER,
  imagePath,
});

const own = (category, id) => {
  const base = fixtureGarments.find(
    (item) => item.userId === USER && item.category === category,
  );
  assert.ok(base, 'fixture with category ' + category);
  return { ...structuredClone(base), id };
};

test('only Storage paths are signed, failures are omitted and the list is capped', async () => {
  const asked = [];
  const resolve = async (g) => {
    asked.push(g.id);
    if (g.id === 'broken') throw new Error('expired url');
    return 'https://signed/' + g.id;
  };
  const garments = [
    garment('storage', 'demo-user-001/a.jpg'),
    garment('public', 'https://cdn.example/x.jpg'),
    garment('broken', 'demo-user-001/b.jpg'),
    garment('local', 'file:///tmp/c.jpg'),
  ];

  assert.deepEqual(await resolveGarmentImages(resolve, garments), {
    storage: 'https://signed/storage',
  });
  assert.deepEqual(asked.sort(), ['broken', 'storage'], 'displayable paths are left to the view');
  assert.deepEqual(await resolveGarmentImages(undefined, garments), {}, 'no resolver, no signing');

  const many = ['a', 'b', 'c', 'd'].map((id) => garment(id, 'demo-user-001/' + id + '.jpg'));
  const capped = await resolveGarmentImages(resolve, many, 2);
  assert.deepEqual(Object.keys(capped), ['a', 'b'], 'at most `limit` signatures');
});

test('fixture mode keeps its demo images: no resolver means no signed urls', async () => {
  const suggestions = await loadSuggestionsScreenData(createFixtureSuggestionsDeps(), {});
  assert.equal(suggestions.outcome.status, 'ready');
  assert.deepEqual(suggestions.garmentImages, {});

  const detail = await loadOutfitDetailData(createFixtureOutfitDetailDeps(), DEMO_OUTFIT_ID);
  assert.deepEqual(detail.garmentImages, {});
});

test('only the garments that reach the proposal cards get a signed url', async () => {
  const asked = [];
  const deps = createFixtureSuggestionsDeps({
    loadProfile: async () => ({ userId: USER, city: null }),
    listGarments: async () => [own('top', 't1'), own('top', 't2'), own('bottom', 'b1')],
    resolveGarmentImage: async (item) => {
      asked.push(item.id);
      return 'https://signed/' + item.id;
    },
  });
  const data = await loadSuggestionsScreenData(deps, { occasion: 'casual' });
  assert.equal(data.outcome.status, 'ready');
  const used = new Set(data.outcome.suggestions.flatMap((suggestion) => suggestion.garmentIds));
  assert.ok(used.size > 0, 'the wardrobe produces looks');
  assert.deepEqual(Object.keys(data.garmentImages).sort(), [...used].sort());
  assert.ok(
    asked.every((id) => used.has(id)),
    'never signs a garment that is not shown: ' + asked.join(','),
  );
});

test('suggestions, outfit detail and the runtime wire the image port', () => {
  const suggestionsHook = read('features/outfits/useSuggestionsScreen.ts');
  assert.match(suggestionsHook, /resolveGarmentImage\?: \(garment: GarmentRef\)/);
  assert.match(suggestionsHook, /garmentImages: Record<string, string>/);
  assert.match(
    suggestionsHook,
    /resolveGarmentImages\(\s*deps\.resolveGarmentImage,\s*garments\.filter/,
  );
  assert.match(
    suggestionsHook,
    /resolveSuggestionImages\(deps, outcome, context\.garments\)/,
    'the loaded data signs the garments of the proposals',
  );

  const detailHook = read('features/outfits/useOutfitDetail.ts');
  assert.match(detailHook, /resolveGarmentImage\?: \(garment: GarmentRef\)/);
  assert.match(detailHook, /garmentImages: Record<string, string>/);

  for (const file of ['features/outfits/SuggestionsScreen.tsx', 'features/outfits/OutfitDetailScreen.tsx']) {
    const screen = read(file);
    assert.match(screen, /uri\?: string/, file + ' must accept the signed url');
    assert.match(
      screen,
      /isDisplayableImagePath\((imagePath|garment\.imagePath)\) \? (imagePath|garment\.imagePath) : uri/,
      file + ' must fall back to the signed url',
    );
  }

  const runtime = read('integration/outfitsRuntime.ts');
  assert.equal(runtime.match(/resolveGarmentImage,/g)?.length, 2, 'both live deps sign images');
  assert.match(read('integration/garmentImage.ts'), /bucket: 'garment-images'/);
});
