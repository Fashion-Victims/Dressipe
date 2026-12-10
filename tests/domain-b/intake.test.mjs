import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_GARMENT_IMAGE_BYTES,
  assertImageAsset,
  assertImageWithinLimit,
  parseCreateGarment,
} from '../../src/contracts/wardrobe/index.ts';
import { base64Bytes, planResize } from '../../src/features/wardrobe/imagePlan.ts';
import {
  INTAKE_COPY,
  initialIntakeState,
  intakeReducer,
  isProcessing,
} from '../../src/features/wardrobe/intakeMachine.ts';
import { createId } from '../../src/features/wardrobe/id.ts';

const user = 'demo-user-001';
const draft = (changes = {}) => ({
  id: 'garment-1',
  userId: user,
  asset: { bucket: 'garment-images', path: user + '/tee.jpg' },
  category: 'top',
  status: 'pending',
  ...changes,
});

test('large images are resized preserving the longest side', () => {
  assert.deepEqual(planResize(3000, 2000), { width: 1600, height: null });
  assert.deepEqual(planResize(2000, 3000), { width: null, height: 1600 });
  assert.equal(planResize(800, 600), null);
  assert.equal(planResize(undefined, undefined), null);
  assert.throws(() => planResize(0, 100), /dimensiones/);
});

test('base64 byte length supports data URLs and padding', () => {
  assert.equal(base64Bytes('aGVsbG8='), 5);
  assert.equal(base64Bytes('data:image/jpeg;base64,aGVsbG8='), 5);
  assert.equal(base64Bytes(undefined), 0);
});

test('image validation rejects non-images and oversized files', () => {
  assert.doesNotThrow(() => assertImageAsset({ uri: 'file://a.jpg', width: 1000, height: 1000 }));
  assert.throws(() => assertImageAsset({ uri: '' }), /imagen/);
  assert.throws(() => assertImageAsset({ uri: 'file://a.pdf', mimeType: 'application/pdf' }));
  assert.throws(
    () => assertImageAsset({ uri: 'file://a.jpg', fileSize: MAX_GARMENT_IMAGE_BYTES * 7 }),
    /demasiado grande/,
  );
  assert.doesNotThrow(() => assertImageWithinLimit(MAX_GARMENT_IMAGE_BYTES));
  assert.throws(() => assertImageWithinLimit(MAX_GARMENT_IMAGE_BYTES + 1), /4 MB/);
  assert.throws(() => assertImageWithinLimit(0), /imagen/);
});

test('a pending garment draft is validated against its owner and category', () => {
  const parsed = parseCreateGarment(draft({ colors: ['blanco', 'blanco'] }), user);
  assert.deepEqual(parsed.colors, ['blanco']);
  assert.equal(parsed.status, 'pending');
  assert.throws(() => parseCreateGarment(draft({ userId: 'bob' }), user), /armario/);
  assert.throws(() => parseCreateGarment(draft({ category: 'hat' }), user));
  assert.throws(() => parseCreateGarment(draft({ status: 'ready' }), user));
  assert.throws(() =>
    parseCreateGarment(draft({ asset: { bucket: 'look-images', path: user + '/a.jpg' } }), user),
  );
});

test('the intake machine walks from idle to analysing and back', () => {
  const started = intakeReducer(initialIntakeState, {
    type: 'start',
    previewUri: 'file://preview.jpg',
    requestId: 'request-1',
  });
  assert.equal(started.status, 'preparing');
  assert.equal(started.requestId, 'request-1');
  assert.equal(isProcessing(started.status), true);

  const uploading = intakeReducer(started, { type: 'uploading' });
  assert.equal(uploading.status, 'uploading');
  const saving = intakeReducer(uploading, { type: 'saving' });
  assert.equal(saving.status, 'saving');
  const analyzing = intakeReducer(saving, { type: 'analyzing', garmentId: 'garment-1' });
  assert.equal(analyzing.status, 'analyzing');
  assert.equal(analyzing.garmentId, 'garment-1');
  assert.equal(isProcessing(analyzing.status), false);

  const failed = intakeReducer(analyzing, {
    type: 'fail',
    error: { code: 'NETWORK', message: 'Sin conexión', retryable: true },
  });
  assert.equal(failed.status, 'error');
  assert.equal(failed.error.retryable, true);
  assert.deepEqual(intakeReducer(failed, { type: 'reset' }), initialIntakeState);
  assert.equal(INTAKE_COPY.analyzing, 'Analizando tu prenda…');
});

test('generated ids are stable version-4 UUIDs usable by the database', () => {
  const id = createId();
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(createId(), id);
});
