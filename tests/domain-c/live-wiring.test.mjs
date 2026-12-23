// Live demo feedback (23/12): C screens must use the user's real wardrobe in live mode and
// never promise more looks than the wardrobe can combine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixtureGarments } from '../../src/features/outfits/fixtures.ts';
import {
  buildSuggestRequest,
  createFixtureSuggestionsDeps,
  loadSuggestionsContext,
  maxLooksFor,
  requestSuggestions,
} from '../../src/features/outfits/useSuggestionsScreen.ts';
import {
  allLooksShownCopy,
  generateLooksLabel,
  possibleLookCount,
} from '../../src/features/outfits/whatToWearModel.ts';

const USER = 'demo-user-001';
const own = (category, id, extra = {}) => {
  const base = fixtureGarments.find(
    (garment) => garment.userId === USER && garment.category === category,
  );
  assert.ok(base, 'fixture with category ' + category);
  return { ...structuredClone(base), id, ...extra };
};

// The wardrobe from the live demo: one shirt, one skirt and one pair of loafers.
const threePieces = [
  own('top', 'live-top'),
  own('bottom', 'live-bottom'),
  own('shoes', 'live-shoes'),
];

test('one top, one bottom and shoes make a single look', () => {
  assert.equal(possibleLookCount(threePieces), 1);
  assert.equal(generateLooksLabel(1), 'Generar 1 look');
  assert.equal(
    allLooksShownCopy(1),
    'Con tus prendas solo hay 1 combinación posible. Añade más prendas para ver más looks.',
  );
});

test('look count multiplies tops by bottoms, adds dresses and ignores unavailable garments', () => {
  const wardrobe = [
    own('top', 't1'),
    own('top', 't2'),
    own('bottom', 'b1'),
    own('bottom', 'b2'),
    own('top', 't3', { archived: true }),
    own('bottom', 'b3', { status: 'pending' }),
    own('shoes', 's1'),
  ];
  assert.equal(possibleLookCount(wardrobe), 4);
  assert.equal(possibleLookCount([own('top', 't1')]), 0);
  assert.equal(generateLooksLabel(2), 'Generar 2 looks');
  assert.equal(generateLooksLabel(9), 'Generar 3 looks');
  assert.equal(generateLooksLabel(0), 'Generar 1 look');
});

test('with three pieces C asks for one look and shows one even if the engine sends three', async () => {
  const deps = createFixtureSuggestionsDeps({
    loadProfile: async () => ({ userId: USER, city: null }),
    listGarments: async () => structuredClone(threePieces),
    // An AI that pads the answer with near-duplicates of the only possible look.
    suggestOutfits: async () => [
      {
        occasion: 'Casual',
        explanation: 'Uno',
        garmentIds: ['live-top', 'live-bottom', 'live-shoes'],
      },
      { occasion: 'Casual', explanation: 'Dos', garmentIds: ['live-top', 'live-bottom'] },
      {
        occasion: 'Casual',
        explanation: 'Tres',
        garmentIds: ['live-bottom', 'live-top', 'live-shoes'],
      },
    ],
  });
  const context = await loadSuggestionsContext(deps, { occasion: 'casual' });
  assert.equal(maxLooksFor(context), 1);
  assert.equal(buildSuggestRequest(context).limit, 1);
  const outcome = await requestSuggestions(deps, context);
  assert.equal(outcome.status, 'ready');
  assert.equal(outcome.suggestions.length, 1);
  assert.deepEqual(outcome.suggestions[0].garmentIds, ['live-top', 'live-bottom', 'live-shoes']);
});

test('the local fallback also stops at the possible looks', async () => {
  const deps = createFixtureSuggestionsDeps({
    loadProfile: async () => ({ userId: USER, city: null }),
    listGarments: async () => structuredClone(threePieces),
    suggestOutfits: async () => {
      throw new Error('AI down');
    },
  });
  const context = await loadSuggestionsContext(deps, { occasion: 'casual' });
  const outcome = await requestSuggestions(deps, context);
  assert.equal(outcome.status, 'ready');
  assert.equal(outcome.source, 'fallback');
  assert.equal(outcome.suggestions.length, 1);
  for (const id of outcome.suggestions[0].garmentIds) {
    assert.ok(
      threePieces.some((garment) => garment.id === id),
      'never invents garment ' + id,
    );
  }
});

test('the big fixture wardrobe still gets three looks', async () => {
  const deps = createFixtureSuggestionsDeps();
  const context = await loadSuggestionsContext(deps, { occasion: 'casual' });
  assert.equal(maxLooksFor(context), 3);
});

const read = (path) => readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');

test('C routes pass the live composition instead of falling back to fixtures', () => {
  const routes = {
    'app/(tabs)/what-to-wear.tsx': ['createWhatToWearDeps', 'useWhatToWearScreen(deps)'],
    'app/outfits/suggestions.tsx': ['createSuggestionsDeps', 'useSuggestionsScreen(deps, params)'],
    'app/outfits/[id].tsx': ['createOutfitDetailDeps', 'useOutfitDetail(id, deps)'],
  };
  for (const [file, needles] of Object.entries(routes)) {
    const text = read(file);
    for (const needle of needles) assert.ok(text.includes(needle), file + ' lacks ' + needle);
  }
  const integration = read('integration/outfitsRuntime.ts');
  assert.match(integration, /mode !== 'live'\) return undefined/);
  assert.match(integration, /getWardrobeRuntime\(\)\.wardrobe\.listGarments\(\)/);
  assert.doesNotMatch(integration, /fixtureGarments|createFixture/);
});

test('the suggestions screen swaps Regenerar for Añadir prenda when every look is shown', () => {
  const screen = read('features/outfits/SuggestionsScreen.tsx');
  assert.match(screen, /state\.cards\.length >= possibleLooks/);
  assert.match(screen, /outcome\.status === 'ready' && !allLooksShown/);
  assert.match(read('features/outfits/WhatToWearScreen.tsx'), /\{looksLabel\}/);
});
