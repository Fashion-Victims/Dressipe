import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import {
  DEMO_USER,
  fixtureCities,
  fixtureGarments,
} from '../../src/features/outfits/fixtures.ts';
import {
  buildSuggestRequest,
  cardsForOutcome,
  createFixtureSuggestionsDeps,
  loadSuggestionsContext,
  loadSuggestionsScreenData,
  requestSuggestions,
  saveSuggestionCard,
} from '../../src/features/outfits/useSuggestionsScreen.ts';

const params = { occasion: 'casual', mood: 'comodo' };

test('fixture screen data produces three own-garment proposals with weather and params', async () => {
  const deps = createFixtureSuggestionsDeps();
  const data = await loadSuggestionsScreenData(deps, params);

  assert.equal(data.context.profile?.userId, DEMO_USER);
  assert.equal(data.context.occasion.label, 'Casual');
  assert.equal(data.context.mood.label, 'Cómodo');
  assert.equal(data.context.weather.status, 'ready');
  assert.equal(data.context.readiness.hasMinimum, true);
  assert.equal(data.outcome.status, 'ready');
  if (data.outcome.status !== 'ready') return;
  assert.equal(data.outcome.source, 'engine');
  assert.equal(data.outcome.suggestions.length, 3);

  const activeOwn = new Set(
    fixtureGarments
      .filter((g) => g.userId === DEMO_USER && g.status === 'ready' && g.archived !== true)
      .map((g) => g.id),
  );
  for (const item of data.outcome.suggestions) {
    assert.ok(item.garmentIds.length > 0);
    for (const id of item.garmentIds) assert.ok(activeOwn.has(id), 'unexpected garment ' + id);
    assert.match(item.explanation, /Casual/);
  }

  const cards = cardsForOutcome(data.context, data.outcome);
  assert.equal(cards.length, 3);
  assert.deepEqual(
    cards.map((card) => card.index),
    [0, 1, 2],
  );
  assert.match(cards[0].title, /^Look 1/);
  assert.ok(cards.every((card) => card.garments.length === card.garmentIds.length));
});

test('the request carries the resolved occasion, profile city and limit 3', async () => {
  const base = createFixtureSuggestionsDeps();
  const requests = [];
  const deps = {
    ...base,
    suggestOutfits: (request) => {
      requests.push(request);
      return base.suggestOutfits(request);
    },
  };
  const data = await loadSuggestionsScreenData(deps, { occasion: 'trabajo', mood: 'audaz' });
  assert.deepEqual(requests, [{ occasion: 'Trabajo', city: fixtureCities[0], limit: 3 }]);
  assert.equal(data.context.occasion.label, 'Trabajo');
  assert.equal(data.context.mood.label, 'Audaz');

  const context = await loadSuggestionsContext(base, {});
  assert.deepEqual(buildSuggestRequest({ ...context, profile: { userId: DEMO_USER, city: null } }), {
    occasion: 'Casual',
    limit: 3,
  });
});

test('proposals containing foreign, archived, pending or unknown garments are never shown', async () => {
  const base = createFixtureSuggestionsDeps();
  const deps = {
    ...base,
    async suggestOutfits() {
      return [
        { occasion: 'Casual', explanation: 'ajena', garmentIds: ['other-user-garment-001', 'demo-garment-shoes-001'] },
        { occasion: 'Casual', explanation: 'archivada', garmentIds: ['demo-garment-top-003', 'demo-garment-shoes-001'] },
        { occasion: 'Casual', explanation: 'pendiente', garmentIds: ['demo-garment-top-004', 'demo-garment-shoes-001'] },
        { occasion: 'Casual', explanation: 'desconocida', garmentIds: ['no-existe'] },
        { occasion: 'Casual', explanation: 'válida 1', garmentIds: ['demo-garment-top-001', 'demo-garment-bottom-001'] },
        { occasion: 'Casual', explanation: 'válida 2', garmentIds: ['demo-garment-dress-001', 'demo-garment-shoes-001'] },
      ];
    },
  };
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.outcome.status, 'ready');
  if (data.outcome.status !== 'ready') return;
  assert.deepEqual(
    data.outcome.suggestions.map((item) => item.explanation),
    ['válida 1', 'válida 2'],
  );
  const ids = data.outcome.suggestions.flatMap((item) => item.garmentIds);
  for (const forbidden of [
    'other-user-garment-001',
    'demo-garment-top-003',
    'demo-garment-top-004',
    'no-existe',
  ]) {
    assert.ok(!ids.includes(forbidden));
  }
});

test('an empty own wardrobe returns the insufficient state without calling suggestions', async () => {
  let called = false;
  const deps = createFixtureSuggestionsDeps({
    async listGarments() {
      return fixtureGarments.filter(
        (g) => g.userId !== DEMO_USER || g.archived === true || g.status !== 'ready',
      );
    },
    async suggestOutfits() {
      called = true;
      return [];
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(called, false);
  assert.equal(data.outcome.status, 'insufficient');
  if (data.outcome.status !== 'insufficient') return;
  assert.equal(data.outcome.reason, 'empty');
  assert.match(data.outcome.message, /vacío/);
  assert.deepEqual(cardsForOutcome(data.context, data.outcome), []);
});

test('a wardrobe without a base combination is blocked with a clear message', async () => {
  let called = false;
  const deps = createFixtureSuggestionsDeps({
    async listGarments() {
      return fixtureGarments.filter((g) => g.id === 'demo-garment-top-001');
    },
    async suggestOutfits() {
      called = true;
      return [];
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(called, false);
  assert.equal(data.outcome.status, 'insufficient');
  if (data.outcome.status !== 'insufficient') return;
  assert.equal(data.outcome.reason, 'missing-base');
  assert.match(data.outcome.message, /parte de arriba|vestido/);
});

test('an engine that returns no rows is reported as insufficient wardrobe', async () => {
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      return [];
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.outcome.status, 'insufficient');
  if (data.outcome.status !== 'insufficient') return;
  assert.equal(data.outcome.reason, 'no-combinations');
  assert.match(data.outcome.message, /tres looks|añade más prendas/i);
});

test('suggestion generation failures surface an error outcome', async () => {
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      throw new DomainError('KIT_ERROR', 'El kit está configurado para fallar.', true);
    },
  });
  const context = await loadSuggestionsContext(deps, params);
  const outcome = await requestSuggestions(deps, context);
  assert.equal(outcome.status, 'error');
  if (outcome.status !== 'error') return;
  assert.equal(outcome.message, 'El kit está configurado para fallar.');
  assert.equal(outcome.retryable, true);
});

test('selecting a proposal saves it as an outfit and returns its id', async () => {
  const deps = createFixtureSuggestionsDeps();
  const data = await loadSuggestionsScreenData(deps, params);
  const cards = cardsForOutcome(data.context, data.outcome);
  const saved = await saveSuggestionCard(deps, cards[0]);
  assert.ok(saved.id);
  assert.equal(saved.userId, DEMO_USER);
  assert.equal(saved.occasion, 'Casual');
  assert.deepEqual(saved.garmentIds, cards[0].garmentIds);
  assert.equal(saved.explanation, cards[0].explanation);
  assert.equal(saved.wornCount, 0);
});
