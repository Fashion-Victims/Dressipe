import test from 'node:test';
import assert from 'node:assert/strict';
import { recordWear, usageCounts, routeFor, sharePolicy } from '../../contracts/reference.mjs';
import manifest from '../../contracts/manifest.json' with { type: 'json' };

const event = (changes = {}) => ({ id: 'event-1', userId: 'user-a', outfitId: 'outfit-1', garmentIds: ['top-1', 'bottom-1'], occurredAt: '2026-12-09T12:00:00Z', idempotencyKey: 'wear-1', ...changes });

test('editing a worn outfit never transfers historical uses to a new garment', () => {
  const outfit = { id: 'outfit-1', garmentIds: ['top-1', 'bottom-1'] };
  const request = event({ garmentIds: outfit.garmentIds });
  const result = recordWear([], request);
  outfit.garmentIds[1] = 'bottom-new';
  assert.deepEqual({ ...usageCounts(result.events, 'user-a') }, { 'top-1': 1, 'bottom-1': 1 });
  assert.equal(usageCounts(result.events, 'user-a')['bottom-new'], undefined);
  assert.throws(() => result.event.garmentIds.push('injected'), TypeError);
});

test('retrying the same wear request is idempotent', () => {
  const first = recordWear([], event());
  const retry = recordWear(first.events, event({ id: 'retry-event', occurredAt: '2026-12-09T12:01:00Z' }));
  assert.equal(retry.events.length, 1);
  assert.equal(retry.event.id, 'event-1');
  assert.equal(retry.replayed, true);
});

test('an idempotency key cannot silently change its garment payload', () => {
  const first = recordWear([], event());
  assert.throws(() => recordWear(first.events, event({ garmentIds: ['another-piece'] })), /IDEMPOTENCY_CONFLICT/);
});

test('idempotency treats garment order as irrelevant without delimiter collisions', () => {
  const first = recordWear([], event());
  assert.equal(recordWear(first.events, event({ garmentIds: ['bottom-1', 'top-1'] })).replayed, true);
  const unusual = recordWear([], event({ garmentIds: ['a', 'b\u0000c'] }));
  assert.throws(() => recordWear(unusual.events, event({ garmentIds: ['a\u0000b', 'c'] })), /IDEMPOTENCY_CONFLICT/);
});

test('idempotency is scoped per authenticated user and counters do not cross users', () => {
  const first = recordWear([], event());
  const second = recordWear(first.events, event({ id: 'event-2', userId: 'user-b' }));
  assert.equal(second.events.length, 2);
  assert.deepEqual({ ...usageCounts(second.events, 'user-a') }, { 'top-1': 1, 'bottom-1': 1 });
  assert.deepEqual({ ...usageCounts(second.events, 'user-b') }, { 'top-1': 1, 'bottom-1': 1 });
});

test('different actual wears increment counts, independent of mutable outfits', () => {
  const first = recordWear([], event());
  const second = recordWear(first.events, event({ id: 'event-2', idempotencyKey: 'wear-2', garmentIds: ['top-1', 'bottom-new'] }));
  assert.deepEqual({ ...usageCounts(second.events, 'user-a') }, { 'top-1': 2, 'bottom-1': 1, 'bottom-new': 1 });
});

test('invalid or duplicate garment entries cannot corrupt a wear event', () => {
  for (const garmentIds of [[], ['x', 'x'], [''], [null]]) assert.throws(() => recordWear([], event({ garmentIds })));
  assert.throws(() => recordWear([], event({ occurredAt: 'not-a-date' })));
  assert.throws(() => recordWear([], event({ userId: '' })));
});

test('event IDs cannot be reused under a different idempotency key', () => {
  assert.throws(() => recordWear(recordWear([], event()).events, event({ idempotencyKey: 'wear-2' })), /EVENT_ID_CONFLICT/);
});

test('existing input data is not mutated', () => {
  const existing = [event()];
  const copy = structuredClone(existing);
  recordWear(existing, event({ id: 'event-2', idempotencyKey: 'wear-2' }));
  assert.deepEqual(existing, copy);
});

test('public navigation uses plural routes from the Expo scaffold', () => {
  assert.equal(routeFor('garmentDetail', 'g1'), '/garments/g1');
  assert.equal(routeFor('outfitDetail', 'o1'), '/outfits/o1');
  assert.equal(routeFor('tryon', 'o1'), '/tryon/o1');
  assert.equal(manifest.routeIds.tryon, 'outfitId');
  assert.equal(routeFor('saveLook'), '/lookbook/save');
  assert.equal(routeFor('authCallback'), '/auth/callback');
  assert.equal(routeFor('resetPassword'), '/auth/reset-password');
});

test('navigation rejects missing IDs and encodes values', () => {
  assert.throws(() => routeFor('outfitDetail', ''));
  assert.throws(() => routeFor('missing', 'id'));
  assert.throws(() => routeFor('saveLook', 'unexpected'));
  assert.equal(routeFor('garmentDetail', 'a/b?c'), '/garments/a%2Fb%3Fc');
});

test('web sharing falls back to download without capability or HTTPS', () => {
  assert.deepEqual(sharePolicy({ platform: 'web', available: false, secureContext: true }), { action: 'download', allowLocalFileUri: false });
  assert.equal(sharePolicy({ platform: 'web', available: true, secureContext: false }).action, 'download');
  assert.deepEqual(sharePolicy({ platform: 'web', available: true, secureContext: true }), { action: 'share', allowLocalFileUri: false });
});

test('native sharing can use local files and still has an unavailable fallback', () => {
  assert.deepEqual(sharePolicy({ platform: 'android', available: true }), { action: 'share', allowLocalFileUri: true });
  assert.equal(sharePolicy({ platform: 'ios', available: false }).action, 'download');
  assert.throws(() => sharePolicy({ platform: 'unknown', available: true }));
});
