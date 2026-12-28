// Live demo feedback (23/12): on Expo Go every garment photo was stored as the 14-byte text
// «File not found». Uploads now send the JPEG bytes the image processing already has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import { createSupabaseWardrobe } from '../../src/features/wardrobe/api.ts';
import {
  base64ToBytes,
  looksLikeJpeg,
  stripDataUrl,
} from '../../src/features/wardrobe/imagePlan.ts';

const session = { userId: 'demo-user-001', accessToken: 'token-demo', email: 'demo@dressipe.app' };
// Smallest JPEG-looking payload: SOI marker + APP0 start.
const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const jpegBase64 = Buffer.from(jpegBytes).toString('base64');
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function wardrobe({ readImage, onSend } = {}) {
  return createSupabaseWardrobe({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    session,
    readImage:
      readImage ??
      (async () => {
        throw new Error('the file URI must not be read when bytes are given');
      }),
    fetcher: async (url, init) => {
      onSend?.(url, init);
      return json({ Key: 'garment-images/demo-user-001/g-1.jpg' });
    },
  });
}

test('base64ToBytes decodes like Buffer, with or without a data URL prefix', () => {
  for (const length of [1, 2, 3, 4, 5, 64, 257]) {
    const source = Uint8Array.from({ length }, (_, i) => (i * 37 + 11) % 256);
    const encoded = Buffer.from(source).toString('base64');
    assert.deepEqual(base64ToBytes(encoded), source);
    assert.deepEqual(base64ToBytes('data:image/jpeg;base64,' + encoded), source);
  }
  assert.equal(stripDataUrl('data:image/jpeg;base64,QUJD\n'), 'QUJD');
  assert.throws(() => base64ToBytes('no es base64!'));
});

test('looksLikeJpeg accepts JPEG bytes and rejects the «File not found» body', () => {
  assert.equal(looksLikeJpeg(jpegBytes), true);
  assert.equal(looksLikeJpeg(new TextEncoder().encode('File not found')), false);
  assert.equal(looksLikeJpeg(new Uint8Array()), false);
});

test('uploadGarmentImage sends the decoded JPEG bytes instead of re-reading the file URI', async () => {
  let sent;
  const port = wardrobe({ onSend: (url, init) => (sent = { url, init }) });
  const asset = await port.uploadGarmentImage({
    id: 'g-1',
    uri: 'file:///cache/ImageManipulator/missing.jpg',
    mimeType: 'image/jpeg',
    size: jpegBytes.length,
    base64: jpegBase64,
  });
  assert.deepEqual(asset, { bucket: 'garment-images', path: 'demo-user-001/g-1.jpg' });
  assert.match(sent.url, /\/storage\/v1\/object\/garment-images\/demo-user-001\/g-1\.jpg$/);
  assert.ok(sent.init.body instanceof ArrayBuffer);
  assert.deepEqual(new Uint8Array(sent.init.body), jpegBytes);
  assert.equal(sent.init.headers['Content-Type'], 'image/jpeg');
});

test('uploadGarmentImage never stores a text error or an empty file as the photo', async () => {
  let uploads = 0;
  const notFound = wardrobe({
    readImage: async () => new Blob(['File not found'], { type: 'text/plain' }),
    onSend: () => uploads++,
  });
  const empty = wardrobe({
    readImage: async () => new Blob([], { type: 'image/jpeg' }),
    onSend: () => uploads++,
  });
  const textAsBase64 = wardrobe({ onSend: () => uploads++ });
  const input = { id: 'g-1', uri: 'file:///x.jpg', mimeType: 'image/jpeg', size: 14 };
  for (const attempt of [
    () => notFound.uploadGarmentImage(input),
    () => empty.uploadGarmentImage(input),
    () =>
      textAsBase64.uploadGarmentImage({
        ...input,
        base64: Buffer.from('File not found').toString('base64'),
      }),
  ]) {
    await assert.rejects(attempt, (error) => error.code === 'INVALID_IMAGE');
  }
  assert.equal(uploads, 0, 'nothing reaches Storage');
});

test('the add flow passes the prepared bytes to the upload', () => {
  const source = (file) =>
    plainSource(readFileSync(new URL('../../src/features/wardrobe/' + file, import.meta.url), 'utf8'));
  assert.match(source('useAddGarment.ts'), /base64: prepared\.base64/);
  assert.match(source('imageProcessing.ts'), /base64: stripDataUrl\(saved\.base64/);
});

test('Mi armario has a floating «Añadir prenda» button once it has garments', () => {
  const screen = plainSource(readFileSync(
    new URL('../../src/features/wardrobe/WardrobeScreen.tsx', import.meta.url),
    'utf8',
  ));
  assert.match(screen, /function AddGarmentFab\(\)/);
  assert.match(screen, /href="\/garments\/new"/);
  assert.match(screen, /accessibilityLabel="Añadir prenda"/);
  assert.match(screen, /width: 56,\s+height: 56/);
  assert.match(screen, /\{tools && <AddGarmentFab \/>\}/);
});
