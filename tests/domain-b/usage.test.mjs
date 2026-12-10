import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fixtureOutfits,
  fixtureWearEvents,
  usageForGarment,
} from '../../src/features/wardrobe/usage.ts';

test('historical wear counts come from immutable events, not the current outfit', () => {
  const top = usageForGarment(fixtureWearEvents, fixtureOutfits, 'demo-garment-top-001');
  assert.equal(top.wornCount, 5);
  assert.equal(top.lastWornAt, '2026-12-05T09:00:00Z');

  const bottom = usageForGarment(fixtureWearEvents, fixtureOutfits, 'demo-garment-bottom-001');
  assert.equal(bottom.wornCount, 5);

  const replacement = usageForGarment(fixtureWearEvents, fixtureOutfits, 'demo-garment-top-002');
  assert.equal(replacement.wornCount, 0);
  assert.deepEqual(replacement.outfits, []);
});

test('outfits are resolved from history but keep the current composition', () => {
  const top = usageForGarment(fixtureWearEvents, fixtureOutfits, 'demo-garment-top-001');
  assert.equal(top.outfits.length, 1);
  const outfit = top.outfits[0];
  assert.equal(outfit.id, 'demo-outfit-001');
  assert.deepEqual(outfit.garmentIds, ['demo-garment-top-002', 'demo-garment-bottom-001']);
});

test('garments never worn have a clean empty usage', () => {
  const usage = usageForGarment(fixtureWearEvents, fixtureOutfits, 'demo-garment-shoes-001');
  assert.equal(usage.wornCount, 0);
  assert.equal(usage.lastWornAt, undefined);
  assert.deepEqual(usage.outfits, []);
});
