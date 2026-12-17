import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import {
  DEMO_USER,
  fixtureCities,
  fixtureGarments,
  rainyWeather,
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

function assertOnlyOwnReadyGarments(suggestions) {
  for (const item of suggestions) {
    for (const id of item.garmentIds) {
      const garment = fixtureGarments.find((candidate) => candidate.id === id);
      assert.ok(garment, 'unknown garment ' + id);
      assert.equal(garment.userId, DEMO_USER);
      assert.equal(garment.status, 'ready');
      assert.notEqual(garment.archived, true);
    }
  }
}

test('an engine or AI failure falls back to deterministic proposals and marks the source', async () => {
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      throw new DomainError('KIT_ERROR', 'El kit está configurado para fallar.', true);
    },
  });
  const context = await loadSuggestionsContext(deps, params);
  const outcome = await requestSuggestions(deps, context);
  assert.equal(outcome.status, 'ready');
  if (outcome.status !== 'ready') return;
  assert.equal(outcome.source, 'fallback');
  assert.equal(outcome.fallbackReason, 'KIT_ERROR');
  assert.equal(outcome.suggestions.length, 3);
  assertOnlyOwnReadyGarments(outcome.suggestions);
  for (const item of outcome.suggestions) assert.match(item.explanation, /Casual/);
});

test('a non-domain failure is reported as AI_UNAVAILABLE in the fallback', async () => {
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      throw new Error('sin red');
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.outcome.status, 'ready');
  if (data.outcome.status !== 'ready') return;
  assert.equal(data.outcome.source, 'fallback');
  assert.equal(data.outcome.fallbackReason, 'AI_UNAVAILABLE');
  assertOnlyOwnReadyGarments(data.outcome.suggestions);
});

test('the deterministic fallback uses the loaded weather and only own garments', async () => {
  const deps = createFixtureSuggestionsDeps({
    async getWeather() {
      return { weather: rainyWeather, source: 'live', fetchedAt: '2026-12-10T12:00:00Z' };
    },
    async getLastWeather() {
      return null;
    },
    async suggestOutfits() {
      throw new DomainError('AI_TIMEOUT', 'La IA tardó demasiado.', true);
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.outcome.status, 'ready');
  if (data.outcome.status !== 'ready') return;
  assert.equal(data.outcome.source, 'fallback');
  assert.equal(data.outcome.fallbackReason, 'AI_TIMEOUT');
  assert.match(data.outcome.suggestions[0].explanation, /Lluvia/);
  assert.ok(data.outcome.suggestions[0].garmentIds.includes('demo-garment-outerwear-001'));
  assertOnlyOwnReadyGarments(data.outcome.suggestions);
});

test('the fallback keeps the last valid weather when the current weather fails', async () => {
  const deps = createFixtureSuggestionsDeps({
    async getWeather() {
      throw new Error('sin conexión');
    },
    async getLastWeather() {
      return { weather: rainyWeather, source: 'cache', fetchedAt: '2026-12-10T12:00:00Z' };
    },
    async suggestOutfits() {
      throw new DomainError('UNAVAILABLE', 'La IA no está disponible.', true);
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.context.weather.status, 'error');
  assert.equal(data.outcome.status, 'ready');
  if (data.outcome.status !== 'ready') return;
  assert.equal(data.outcome.source, 'fallback');
  assert.match(data.outcome.suggestions[0].explanation, /Lluvia/);
});

test('AI output with only foreign or unavailable garments is discarded and replaced by the fallback', async () => {
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      return [
        {
          occasion: 'Casual',
          explanation: 'propuesta ajena',
          garmentIds: ['other-user-garment-001', 'demo-garment-shoes-001'],
        },
        {
          occasion: 'Casual',
          explanation: 'propuesta archivada',
          garmentIds: ['demo-garment-top-003', 'demo-garment-shoes-001'],
        },
      ];
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.outcome.status, 'ready');
  if (data.outcome.status !== 'ready') return;
  assert.equal(data.outcome.source, 'fallback');
  assert.equal(data.outcome.fallbackReason, 'INVALID_RESPONSE');
  assert.ok(data.outcome.suggestions.length > 0);
  assertOnlyOwnReadyGarments(data.outcome.suggestions);
  assert.ok(!data.outcome.suggestions.some((item) => item.explanation === 'propuesta ajena'));
  const cards = cardsForOutcome(data.context, data.outcome);
  assert.ok(
    cards.every((card) => card.garments.every((garment) => !garment.id.startsWith('other-user'))),
  );
});

test('INSUFFICIENT_WARDROBE from the engine is an insufficient state, not a generic error', async () => {
  let fallbackCalled = false;
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      throw new DomainError(
        'INSUFFICIENT_WARDROBE',
        'Añade prendas a tu armario antes de generar propuestas.',
        false,
      );
    },
    fallback() {
      fallbackCalled = true;
      return [];
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(fallbackCalled, false);
  assert.equal(data.outcome.status, 'insufficient');
  if (data.outcome.status !== 'insufficient') return;
  assert.equal(data.outcome.reason, 'no-combinations');
  assert.equal(data.outcome.message, 'Añade prendas a tu armario antes de generar propuestas.');
});

test('when the engine and the deterministic fallback both yield nothing an error outcome is returned', async () => {
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      throw new DomainError('UNAVAILABLE', 'La IA no está disponible.', true);
    },
    fallback() {
      return [];
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.outcome.status, 'error');
  if (data.outcome.status !== 'error') return;
  assert.equal(data.outcome.message, 'La IA no está disponible.');
  assert.equal(data.outcome.retryable, true);
});

test('a throwing fallback also ends in the retryable error state', async () => {
  const deps = createFixtureSuggestionsDeps({
    async suggestOutfits() {
      throw new DomainError('NETWORK', 'La conexión está tardando demasiado. Inténtalo de nuevo.', true);
    },
    fallback() {
      throw new Error('motor roto');
    },
  });
  const data = await loadSuggestionsScreenData(deps, params);
  assert.equal(data.outcome.status, 'error');
  if (data.outcome.status !== 'error') return;
  assert.match(data.outcome.message, /conexión/);
  assert.equal(data.outcome.retryable, true);
});

test('a profile without city still requests proposals and omits the weather from the fallback', async () => {
  const base = createFixtureSuggestionsDeps();
  const requests = [];
  const deps = {
    ...base,
    async loadProfile() {
      return { userId: DEMO_USER, city: null };
    },
    suggestOutfits(request) {
      requests.push(request);
      throw new DomainError('AI_UNAVAILABLE', 'IA no disponible.', true);
    },
  };
  const data = await loadSuggestionsScreenData(deps, params);
  assert.deepEqual(data.context.weather, { status: 'no-city' });
  assert.deepEqual(requests, [{ occasion: 'Casual', limit: 3 }]);
  assert.equal(data.outcome.status, 'ready');
  if (data.outcome.status !== 'ready') return;
  assert.equal(data.outcome.source, 'fallback');
  assert.match(data.outcome.suggestions[0].explanation, /sin datos de tiempo/);
  assertOnlyOwnReadyGarments(data.outcome.suggestions);
});

test('profile or garment load failures reject so the route can show the retryable load error', async () => {
  const deps = createFixtureSuggestionsDeps({
    async loadProfile() {
      throw new Error('perfil no disponible');
    },
  });
  await assert.rejects(() => loadSuggestionsScreenData(deps, params), /perfil no disponible/);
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
