import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import { createFixtureOutfits, loadingFixtureOutfits } from '../../src/features/outfits/mock.ts';
import { createOpenMeteoWeather } from '../../src/lib/weather/openMeteo.ts';
import { DEMO_BOTTOM_ID, DEMO_OUTFIT_ID, DEMO_TOP_ID, DEMO_USER } from '../../src/features/outfits/fixtures.ts';
import { createIsolatedOutfitsHarness } from '../../src/features/outfits/harness.ts';

// US-17.7 / #92 quality evidence: isolation, slow network, and immutable history.

test('edited outfit after five uses keeps historical wear stats immutable', async () => {
  const outfits = createFixtureOutfits();
  const before = await outfits.getOutfit(DEMO_OUTFIT_ID);
  assert.equal(before.wornCount, 5);

  // Edit composition after 5 historical uses.
  const edited = await outfits.replaceGarment({
    outfitId: DEMO_OUTFIT_ID,
    fromGarmentId: DEMO_TOP_ID,
    toGarmentId: 'demo-garment-top-002',
  });
  assert.deepEqual(edited.garmentIds.sort(), [DEMO_BOTTOM_ID, 'demo-garment-top-002'].sort());

  // Historical count stays based on real wear events, not current composition.
  const after = await outfits.getOutfit(DEMO_OUTFIT_ID);
  assert.equal(after.wornCount, 5);

  const history = outfits.events().filter((event) => event.outfitId === DEMO_OUTFIT_ID);
  assert.equal(history.length, 5);
  for (const event of history) {
    assert.deepEqual(event.garmentIds, [DEMO_TOP_ID, DEMO_BOTTOM_ID]);
    assert.ok(!event.garmentIds.includes('demo-garment-top-002'));
  }

  // New use after edit creates a new snapshot; old events remain unchanged.
  const marked = await outfits.markOutfitWorn({
    outfitId: DEMO_OUTFIT_ID,
    idempotencyKey: 'quality-after-edit-1',
  });
  assert.equal(marked.replayed, false);
  assert.deepEqual(marked.event.garmentIds.sort(), [DEMO_BOTTOM_ID, 'demo-garment-top-002'].sort());
  assert.equal((await outfits.getOutfit(DEMO_OUTFIT_ID)).wornCount, 6);
  const oldEvents = outfits.events().filter((event) => event.outfitId === DEMO_OUTFIT_ID && event.idempotencyKey !== 'quality-after-edit-1');
  assert.equal(oldEvents.length, 5);
  assert.ok(oldEvents.every((event) => event.garmentIds.includes(DEMO_TOP_ID)));
});

test('isolation: another user cannot read or mutate demo-user outfits', async () => {
  const other = createFixtureOutfits({ userId: 'other-user-002' });
  await assert.rejects(
    () => other.getOutfit(DEMO_OUTFIT_ID),
    (error) => error instanceof DomainError && ['NOT_FOUND', 'FORBIDDEN'].includes(error.code),
  );
  await assert.rejects(
    () => other.replaceGarment({ outfitId: DEMO_OUTFIT_ID, fromGarmentId: DEMO_TOP_ID, toGarmentId: DEMO_BOTTOM_ID }),
    (error) => error instanceof DomainError && ['NOT_FOUND', 'FORBIDDEN', 'INVALID_OUTFIT', 'INVALID_GARMENTS'].includes(error.code),
  );
  await assert.rejects(
    () => other.markOutfitWorn({ outfitId: DEMO_OUTFIT_ID, idempotencyKey: 'other-user-key' }),
    (error) => error instanceof DomainError && ['NOT_FOUND', 'FORBIDDEN', 'INVALID_OUTFIT'].includes(error.code),
  );

  // The owner harness still sees only own data.
  const owner = createIsolatedOutfitsHarness();
  const own = await owner.outfits.getOutfit(DEMO_OUTFIT_ID);
  assert.equal(own.userId, DEMO_USER);
});

test('slow network/loading remains pending until the transport resolves (no silent failure)', async () => {
  const outfits = loadingFixtureOutfits(30);
  let settled = false;
  const pending = outfits.getOutfit(DEMO_OUTFIT_ID).then((value) => {
    settled = true;
    return value;
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(settled, false);
  const outfit = await pending;
  assert.equal(outfit.id, DEMO_OUTFIT_ID);
});

test('slow/aborted weather request maps to retryable WEATHER_UNAVAILABLE', async () => {
  const weather = createOpenMeteoWeather({
    fetcher: async () => {
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    },
  });
  await assert.rejects(
    () => weather.getWeather({ name: 'Barcelona', latitude: 41.3874, longitude: 2.1686, countryCode: 'ES' }),
    (error) => error instanceof DomainError && error.code === 'WEATHER_UNAVAILABLE' && error.retryable === true,
  );
});
