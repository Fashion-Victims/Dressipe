import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTodayStats, greetingForHour, pickLastLook, visibleGarmentCount } from '../../src/features/outfits/todayModel.ts';

test('greeting follows local hour', () => {
  assert.equal(greetingForHour(8), 'Buenos días');
  assert.equal(greetingForHour(13), 'Buenas tardes');
  assert.equal(greetingForHour(21), 'Buenas noches');
});

test('today stats only count recorded wears', () => {
  const stats = computeTodayStats([
    { id: 'a', userId: 'u', garmentIds: ['g1'], occasion: 'Casual', explanation: '', wornCount: 2 },
    { id: 'b', userId: 'u', garmentIds: ['g2'], occasion: 'Trabajo', explanation: '', wornCount: 0 },
  ]);
  assert.equal(stats.outfits, 2);
  assert.equal(stats.totalWears, 2);
  assert.equal(stats.mostWorn?.outfit.id, 'a');
});

test('pickLastLook prefers worn outfits and falls back to first', () => {
  assert.equal(pickLastLook([]), null);
  const fallback = pickLastLook([{ id: 'x', userId: 'u', garmentIds: ['g1'], occasion: 'Casual', explanation: '', wornCount: 0 }]);
  assert.equal(fallback?.id, 'x');
});

test('visibleGarmentCount ignores archived and non-ready garments', () => {
  assert.equal(visibleGarmentCount([
    { id: '1', userId: 'u', category: 'top', colors: [], seasons: [], styleTags: [], tryonable: true, status: 'ready', archived: false },
    { id: '2', userId: 'u', category: 'top', colors: [], seasons: [], styleTags: [], tryonable: true, status: 'pending', archived: false },
    { id: '3', userId: 'u', category: 'top', colors: [], seasons: [], styleTags: [], tryonable: true, status: 'ready', archived: true },
  ]), 1);
});
