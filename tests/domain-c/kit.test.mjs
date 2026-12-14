import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import { createFixtureWeather } from '../../src/lib/weather/mock.ts';
import { rainyWeather, warmWeather } from '../../src/lib/weather/fixtures.ts';
import {
  DEMO_BOTTOM_ID,
  DEMO_OUTFIT_IMAGE,
  DEMO_OUTFIT_ID,
  DEMO_TOP_ID,
  DEMO_USER,
  fixtureCities,
  fixtureGarments,
  outfitStates,
  suggestionStates,
  weatherStates,
} from '../../src/features/outfits/fixtures.ts';
import {
  createFixtureOutfits,
  emptyFixtureOutfits,
  failingFixtureOutfits,
  loadingFixtureOutfits,
} from '../../src/features/outfits/mock.ts';

const user = DEMO_USER;

test('success scenario supports the full C lifecycle without network', async () => {
  const weather = createFixtureWeather({ weather: rainyWeather });
  const outfits = createFixtureOutfits({ weather, city: fixtureCities[0] });

  const suggestions = await outfits.suggestOutfits({
    occasion: 'Casual',
    city: fixtureCities[0],
  });
  assert.ok(suggestions.length > 0);
  assert.ok(suggestions[0].garmentIds.includes('demo-garment-outerwear-001'));
  assert.match(suggestions[0].explanation, /Lluvia/);
  for (const suggestion of suggestions) {
    assert.deepEqual(Object.keys(suggestion).sort(), [
      'explanation',
      'garmentIds',
      'occasion',
    ]);
    assert.equal(suggestion.occasion, 'Casual');
  }

  const outfit = await outfits.getOutfit(DEMO_OUTFIT_ID);
  assert.deepEqual(outfit.garmentIds, [DEMO_TOP_ID, DEMO_BOTTOM_ID]);

  const saved = await outfits.saveOutfit({
    garmentIds: ['demo-garment-top-002', 'demo-garment-bottom-002'],
    occasion: 'Trabajo',
    explanation: 'Camisa azul con pantalón negro.',
  });
  assert.equal(saved.userId, user);
  assert.equal(saved.wornCount, 0);
  assert.equal((await outfits.getOutfit(saved.id)).occasion, 'Trabajo');

  const replaced = await outfits.replaceGarment({
    outfitId: DEMO_OUTFIT_ID,
    fromGarmentId: DEMO_TOP_ID,
    toGarmentId: 'demo-garment-top-002',
  });
  assert.ok(replaced.garmentIds.includes('demo-garment-top-002'));
  assert.ok(!replaced.garmentIds.includes(DEMO_TOP_ID));

  const byGarment = await outfits.listOutfitsByGarment(DEMO_BOTTOM_ID);
  assert.ok(byGarment.some((item) => item.id === DEMO_OUTFIT_ID));

  const marked = await outfits.markOutfitWorn({
    outfitId: DEMO_OUTFIT_ID,
    idempotencyKey: 'kit-wear-key-1',
  });
  assert.equal(marked.replayed, false);
  assert.equal(marked.outfit.wornCount, 6);
  assert.deepEqual(marked.event.garmentIds, ['demo-garment-top-002', DEMO_BOTTOM_ID]);

  const replay = await outfits.markOutfitWorn({
    outfitId: DEMO_OUTFIT_ID,
    idempotencyKey: 'kit-wear-key-1',
  });
  assert.equal(replay.replayed, true);
  assert.equal(replay.event.id, marked.event.id);
  assert.equal(replay.outfit.wornCount, 6);

  await assert.rejects(
    () =>
      outfits.markOutfitWorn({
        outfitId: 'demo-outfit-002',
        idempotencyKey: 'kit-wear-key-1',
      }),
    (error) => error instanceof DomainError && error.code === 'IDEMPOTENCY_CONFLICT',
  );
});

test('replacing a garment never rewrites immutable wear history', async () => {
  const outfits = createFixtureOutfits();
  const historyBefore = outfits.events().filter((event) => event.outfitId === DEMO_OUTFIT_ID);
  assert.equal(historyBefore.length, 5);

  await outfits.replaceGarment({
    outfitId: DEMO_OUTFIT_ID,
    fromGarmentId: DEMO_TOP_ID,
    toGarmentId: 'demo-garment-top-002',
  });

  const historyAfter = outfits.events().filter((event) => event.outfitId === DEMO_OUTFIT_ID);
  assert.equal(historyAfter.length, 5);
  for (const event of historyAfter) {
    assert.ok(event.garmentIds.includes(DEMO_TOP_ID));
    assert.ok(!event.garmentIds.includes('demo-garment-top-002'));
  }
  assert.equal((await outfits.getOutfit(DEMO_OUTFIT_ID)).wornCount, 5);
});

test('foreign, archived and pending garments are rejected with domain errors', async () => {
  const outfits = createFixtureOutfits();
  const invalid = [
    { id: 'other-user-garment-001', code: 'FORBIDDEN' },
    { id: 'demo-garment-top-003', code: 'INVALID_GARMENTS' },
    { id: 'demo-garment-top-004', code: 'INVALID_GARMENTS' },
    { id: 'missing-garment', code: 'NOT_FOUND' },
  ];
  for (const { id, code } of invalid) {
    await assert.rejects(
      () => outfits.saveOutfit({ garmentIds: [id], occasion: 'Casual' }),
      (error) => error instanceof DomainError && error.code === code,
    );
  }

  await assert.rejects(
    () =>
      outfits.replaceGarment({
        outfitId: DEMO_OUTFIT_ID,
        fromGarmentId: DEMO_TOP_ID,
        toGarmentId: 'other-user-garment-001',
      }),
    /no es tuya/,
  );
  await assert.rejects(
    () => outfits.getOutfit('missing-outfit'),
    (error) => error instanceof DomainError && error.code === 'NOT_FOUND',
  );
});

test('empty scenario returns empty collections and never invents data', async () => {
  const outfits = emptyFixtureOutfits();
  assert.deepEqual(
    await outfits.suggestOutfits({ occasion: 'Casual', city: fixtureCities[0] }),
    [],
  );
  assert.deepEqual(await outfits.listOutfitsByGarment(DEMO_TOP_ID), []);
  assert.deepEqual(outfits.snapshot(), []);
  assert.deepEqual(outfits.events(), []);
  await assert.rejects(() => outfits.getOutfit(DEMO_OUTFIT_ID), /No se ha encontrado/);
});

test('error scenario rejects every operation with a retryable domain error', async () => {
  const outfits = failingFixtureOutfits();
  const operations = [
    () => outfits.suggestOutfits({ occasion: 'Casual' }),
    () => outfits.getOutfit(DEMO_OUTFIT_ID),
    () =>
      outfits.saveOutfit({
        garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID],
        occasion: 'Casual',
      }),
    () =>
      outfits.replaceGarment({
        outfitId: DEMO_OUTFIT_ID,
        fromGarmentId: DEMO_TOP_ID,
        toGarmentId: 'demo-garment-top-002',
      }),
    () => outfits.listOutfitsByGarment(DEMO_TOP_ID),
    () => outfits.markOutfitWorn({ outfitId: DEMO_OUTFIT_ID, idempotencyKey: 'k' }),
  ];
  for (const operation of operations) {
    await assert.rejects(
      operation,
      (error) => error instanceof DomainError && error.code === 'KIT_ERROR' && error.retryable,
    );
  }
});

test('loading scenario stays pending until the simulated transport answers', async () => {
  const outfits = loadingFixtureOutfits(30);
  let settled = false;
  const pending = outfits.getOutfit(DEMO_OUTFIT_ID).finally(() => {
    settled = true;
  });
  await Promise.resolve();
  assert.equal(settled, false);
  const outfit = await pending;
  assert.equal(outfit.id, DEMO_OUTFIT_ID);
});

test('weather changes the proposal and absence of weather is explicit', async () => {
  const cold = createFixtureOutfits({
    weather: createFixtureWeather({ weather: rainyWeather }),
    city: fixtureCities[0],
  });
  const rainy = await cold.suggestOutfits({ occasion: 'Casual', city: fixtureCities[0] });
  assert.ok(rainy[0].garmentIds.includes('demo-garment-outerwear-001'));

  const hot = createFixtureOutfits({
    weather: createFixtureWeather({ weather: warmWeather }),
    city: fixtureCities[0],
  });
  const warm = await hot.suggestOutfits({ occasion: 'Casual', city: fixtureCities[0] });
  assert.ok(!warm[0].garmentIds.includes('demo-garment-outerwear-001'));

  const noWeather = createFixtureOutfits();
  const fallback = await noWeather.suggestOutfits({ occasion: 'Casual' });
  assert.match(fallback[0].explanation, /sin datos de tiempo/);

  const failing = createFixtureOutfits({
    weather: createFixtureWeather({ scenario: 'error' }),
    city: fixtureCities[0],
  });
  const degraded = await failing.suggestOutfits({ occasion: 'Casual' });
  assert.match(degraded[0].explanation, /sin datos de tiempo/);
});

test('fixtures use shared ids, own images and defensive copies', async () => {
  assert.deepEqual(Object.keys(outfitStates).sort(), ['empty', 'error', 'loading', 'success']);
  assert.deepEqual(Object.keys(suggestionStates).sort(), ['empty', 'error', 'loading', 'success']);
  assert.deepEqual(Object.keys(weatherStates).sort(), ['empty', 'error', 'loading', 'success']);
  assert.equal(outfitStates.success.status, 'success');
  assert.equal(suggestionStates.empty.status, 'empty');
  assert.equal(weatherStates.error.status, 'error');

  assert.equal(DEMO_OUTFIT_IMAGE, 'assets/outfits/outfit-demo.png');
  assert.doesNotThrow(() =>
    readFileSync(new URL('../../assets/outfits/outfit-demo.png', import.meta.url)),
  );
  for (const garment of fixtureGarments) {
    assert.ok(garment.imagePath?.startsWith(garment.userId + '/'));
    assert.ok(!/^https?:/.test(garment.imagePath ?? ''));
  }

  const outfits = createFixtureOutfits();
  const first = await outfits.getOutfit(DEMO_OUTFIT_ID);
  first.garmentIds.push('mutated');
  const second = await outfits.getOutfit(DEMO_OUTFIT_ID);
  assert.ok(!second.garmentIds.includes('mutated'));

  const events = outfits.events();
  events[0].garmentIds.push('mutated');
  assert.ok(!outfits.events()[0].garmentIds.includes('mutated'));
});
