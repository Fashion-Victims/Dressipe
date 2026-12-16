/** US-12 (#25, #24): pure pill logic, tryonable filtering and the 24 h expiry notice. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { canTryOn, parseTryon } from '../../src/contracts/tryon/index.ts';
import {
  buildPills,
  expiryNotice,
  garmentsToTry,
  isCreating,
  pollTimedOut,
  progressFor,
  readyPills,
  tryonErrorMessage,
  unavailableReason,
} from '../../src/features/tryon/tryonPills.ts';

const user = 'user-1';
const garment = (id, changes = {}) => ({
  id,
  userId: user,
  imagePath: user + '/' + id + '.png',
  category: 'top',
  tryonable: true,
  status: 'ready',
  ...changes,
});
const tryon = (garmentId, changes = {}) => ({
  id: 't-' + garmentId,
  userId: user,
  garmentId,
  status: 'pending',
  ...changes,
});

test('shoes, bags and accessories never offer try-on, even if B marks them tryonable', () => {
  for (const category of ['shoes', 'bag', 'accessory']) {
    const item = garment('g', { category, tryonable: true });
    assert.equal(canTryOn(item, user), false);
    assert.match(unavailableReason(item, user), /calzado, los bolsos y los accesorios/);
  }
  for (const category of ['top', 'bottom', 'dress', 'outerwear']) {
    assert.equal(canTryOn(garment('g', { category }), user), true);
  }
});

test('unavailable reasons cover tryonable false, archived, processing and foreign garments', () => {
  assert.match(unavailableReason(garment('g', { tryonable: false }), user), /no se puede probar/);
  assert.match(unavailableReason(garment('g', { archived: true }), user), /archivada/);
  assert.match(unavailableReason(garment('g', { status: 'pending' }), user), /procesando/);
  assert.match(unavailableReason(garment('g', { userId: 'other' }), user), /no es tuya/);
  assert.equal(unavailableReason(garment('g'), user), undefined);
});

test('one pill per garment in outfit order with idle, creating, ready, rejected and unavailable', () => {
  const garments = [
    garment('top'),
    garment('bottom', { category: 'bottom' }),
    garment('coat', { category: 'outerwear' }),
    garment('dress', { category: 'dress' }),
    garment('shoes', { category: 'shoes', tryonable: false }),
  ];
  const tryons = [
    tryon('top', { status: 'ready', imagePath: user + '/r.png' }),
    tryon('bottom', { status: 'processing' }),
    tryon('coat', { status: 'rejected', errorCode: 'GARMENT_REJECTED' }),
  ];
  const pills = buildPills(garments, tryons, user);
  assert.deepEqual(
    pills.map((pill) => [pill.garmentId, pill.state, pill.canRetry]),
    [
      ['top', 'ready', false],
      ['bottom', 'creating', false],
      ['coat', 'rejected', true],
      ['dress', 'idle', false],
      ['shoes', 'unavailable', false],
    ],
  );
  assert.match(pills[2].message, /foto de la prenda más clara/);
  assert.equal(isCreating(pills), true);
  assert.deepEqual(
    readyPills(pills).map((pill) => pill.garmentId),
    ['top'],
  );
  assert.deepEqual(garmentsToTry(pills), ['coat', 'dress']);
});

test('the latest try-on of a garment wins after a retry', () => {
  const pills = buildPills(
    [garment('top')],
    [
      tryon('top', { id: 't-1', status: 'rejected', errorCode: 'GARMENT_REJECTED' }),
      tryon('top', { id: 't-2', status: 'pending' }),
    ],
    user,
  );
  assert.equal(pills[0].state, 'creating');
  assert.equal(pills[0].tryon.id, 't-2');
});

test('retry is offered for provider errors and timeouts, not for final failures', () => {
  const pillFor = (errorCode, status = 'error') =>
    buildPills([garment('g')], [tryon('g', { status, errorCode })], user)[0];
  assert.equal(pillFor('PROVIDER_ERROR').canRetry, true);
  assert.equal(pillFor('TIMEOUT').canRetry, true);
  assert.equal(pillFor('GARMENT_REJECTED', 'rejected').canRetry, true);
  assert.equal(pillFor('QUOTA_EXCEEDED').canRetry, false);
  assert.equal(pillFor('PERSON_PHOTO_REJECTED', 'rejected').canRetry, false);
  assert.match(pillFor('PERSON_PHOTO_REJECTED', 'rejected').message, /foto de cuerpo/);
  assert.equal(tryonErrorMessage('UNKNOWN_CODE'), tryonErrorMessage('PROVIDER_ERROR'));
});

test('progress grows towards 95 % and never reaches 100 before the result', () => {
  assert.equal(progressFor(1000, 1000), 0);
  const at15 = progressFor(0, 15_000);
  const at30 = progressFor(0, 30_000);
  assert.ok(at15 > 20 && at15 < at30, 'grows over time');
  assert.equal(progressFor(0, 10 * 60_000), 95);
  assert.equal(pollTimedOut(0, 60_000), false);
  assert.equal(pollTimedOut(0, 3 * 60_000), true);
});

test('expiry notice only when the ready image still lives at the provider', () => {
  const now = Date.parse('2026-12-14T12:00:00Z');
  const saved = tryon('g', { status: 'ready', imagePath: user + '/r.png' });
  assert.equal(expiryNotice(saved, now), undefined);

  const notSaved = tryon('g', {
    status: 'ready',
    previewUrl: 'https://cdn.example/r.png',
    expiresAt: '2026-12-15T05:30:00Z',
  });
  assert.deepEqual(expiryNotice(notSaved, now).hoursLeft, 18);
  assert.match(expiryNotice(notSaved, now).message, /caduca en 18 horas/);

  const almost = { ...notSaved, expiresAt: '2026-12-14T12:20:00Z' };
  assert.match(expiryNotice(almost, now).message, /menos de 1 hora/);

  const gone = { ...notSaved, expiresAt: '2026-12-14T11:00:00Z' };
  assert.equal(expiryNotice(gone, now).hoursLeft, 0);
  assert.match(expiryNotice(gone, now).message, /caducado/);

  const fromCreated = { ...notSaved, expiresAt: undefined, createdAt: '2026-12-14T10:00:00Z' };
  assert.equal(expiryNotice(fromCreated, now).hoursLeft, 22);
});

test('a ready try-on needs our image or an https provider preview', () => {
  const raw = { id: 't', userId: user, garmentId: 'g', status: 'ready' };
  assert.throws(() => parseTryon(raw), { code: 'INVALID_DATA' });
  assert.throws(() => parseTryon({ ...raw, previewUrl: 'http://insecure/r.png' }), {
    code: 'INVALID_DATA',
  });
  const parsed = parseTryon({
    ...raw,
    previewUrl: 'https://cdn.example/r.png',
    expiresAt: '2026-12-15T10:00:00Z',
  });
  assert.equal(parsed.previewUrl, 'https://cdn.example/r.png');
  assert.equal(parsed.expiresAt, '2026-12-15T10:00:00Z');
  assert.equal(parseTryon({ ...raw, imagePath: user + '/r.png' }).imagePath, user + '/r.png');
});

test('results carry an honest disclaimer about cut and size', async () => {
  const { RESULT_DISCLAIMER } = await import('../../src/features/tryon/tryonPills.ts');
  assert.match(RESULT_DISCLAIMER, /orientativa/);
  assert.match(RESULT_DISCLAIMER, /corte y la talla/);
});
