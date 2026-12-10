import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAsset,
  parseGarment,
  parseGarmentFilter,
} from '../../src/contracts/wardrobe/index.ts';
import { consumePublicWardrobe, publishWardrobePort } from '../../src/contracts/wardrobe/ports.ts';

const user = 'demo-user-001';
const raw = (changes = {}) => ({
  id: 'g-1',
  userId: user,
  name: 'Camiseta blanca',
  imagePath: user + '/tee.png',
  category: 'top',
  colors: ['blanco', 'blanco'],
  seasons: ['verano'],
  styleTags: ['básico'],
  tryonable: true,
  status: 'ready',
  ...changes,
});

test('a valid garment is normalised and duplicates are removed', () => {
  const garment = parseGarment(raw(), user);
  assert.equal(garment.category, 'top');
  assert.deepEqual(garment.colors, ['blanco']);
  assert.equal(garment.userId, user);
  assert.deepEqual(garment.asset, undefined);
});

test('garment data from another user or an unsafe path is rejected', () => {
  assert.throws(() => parseGarment(raw({ userId: 'bob' }), user), /armario/);
  for (const imagePath of [
    'bob/tee.png',
    'https://private/tee.png',
    user + '/../bob/tee.png',
    user + '/a%2e%2e/b.png',
    user + '\\tee.png',
    '/tee.png',
  ]) {
    assert.throws(() => parseGarment(raw({ imagePath }), user), imagePath);
  }
});

test('categories, statuses and tryonable are validated', () => {
  assert.throws(() => parseGarment(raw({ category: 'hat' }), user));
  assert.throws(() => parseGarment(raw({ status: 'lost' }), user));
  assert.throws(() => parseGarment(raw({ tryonable: 'yes' }), user));
  assert.throws(() => parseGarment(raw({ colors: 'blanco' }), user));
});

test('asset references stay inside the garment-images bucket', () => {
  assert.deepEqual(parseAsset({ bucket: 'garment-images', path: user + '/tee.png' }, user), {
    bucket: 'garment-images',
    path: user + '/tee.png',
  });
  assert.throws(() => parseAsset({ bucket: 'look-images', path: user + '/tee.png' }, user));
  assert.throws(() => parseAsset({ bucket: 'garment-images', path: 'bob/tee.png' }, user));
});

test('filters are validated and empty values are dropped', () => {
  assert.deepEqual(parseGarmentFilter(undefined), {});
  assert.deepEqual(parseGarmentFilter({ category: 'top', colors: ['blanco'], query: '  ' }), {
    category: 'top',
    colors: ['blanco'],
  });
  assert.throws(() => parseGarmentFilter({ category: 'hat' }), /filtro/);
});

test('the public port keeps the Result envelope and adapts back to exceptions', async () => {
  const publicPort = publishWardrobePort({
    async listGarments() {
      return [parseGarment(raw(), user)];
    },
    async getGarment() {
      throw new Error('offline');
    },
    async resolveAsset() {
      return 'https://signed.example/tee.png';
    },
  });
  const listed = await publicPort.listGarments();
  assert.equal(listed.ok, true);
  assert.equal(listed.data.length, 1);

  const failed = await publicPort.getGarment('g-1');
  assert.equal(failed.ok, false);
  assert.equal(failed.error.retryable, true);

  const internal = consumePublicWardrobe(publicPort);
  assert.equal((await internal.listGarments()).length, 1);
  await assert.rejects(() => internal.getGarment('g-1'), /armario/);
});
