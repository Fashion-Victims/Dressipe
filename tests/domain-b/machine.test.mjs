import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialWardrobeState,
  isFilteredEmpty,
  isInitialEmpty,
  wardrobeReducer,
} from '../../src/features/wardrobe/machine.ts';

const garment = { id: 'g-1' };
const failure = { code: 'NETWORK', message: 'Sin conexión', retryable: true };

test('the wardrobe starts loading and reaches a ready state', () => {
  assert.equal(initialWardrobeState.status, 'loading');
  const ready = wardrobeReducer(initialWardrobeState, { type: 'success', garments: [garment] });
  assert.equal(ready.status, 'ready');
  assert.deepEqual(ready.garments, [garment]);
});

test('a failed load is visible and keeps previously loaded garments', () => {
  const ready = wardrobeReducer(initialWardrobeState, { type: 'success', garments: [garment] });
  const failed = wardrobeReducer(ready, { type: 'failure', error: failure });
  assert.equal(failed.status, 'error');
  assert.equal(failed.error.retryable, true);
  assert.deepEqual(failed.garments, [garment]);
});

test('retrying returns to loading without dropping the current list', () => {
  const ready = wardrobeReducer(initialWardrobeState, { type: 'success', garments: [garment] });
  const loading = wardrobeReducer(ready, { type: 'load' });
  assert.equal(loading.status, 'loading');
  assert.deepEqual(loading.garments, [garment]);
});

test('empty wardrobe and filtered-empty results are distinguished', () => {
  const empty = wardrobeReducer(initialWardrobeState, { type: 'success', garments: [] });
  assert.equal(isInitialEmpty(empty), true);
  assert.equal(isFilteredEmpty(empty, 0), false);

  const ready = wardrobeReducer(initialWardrobeState, { type: 'success', garments: [garment] });
  assert.equal(isInitialEmpty(ready), false);
  assert.equal(isFilteredEmpty(ready, 0), true);
  assert.equal(isFilteredEmpty(ready, 1), false);
});
