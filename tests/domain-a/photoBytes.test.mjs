// Live demo (23/12): on Expo Go the body photo was stored as the 14-byte text «File not found».
// Body photo and avatar uploads now send the JPEG bytes from the compression step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONSENT_VERSION, parseBodyPhotoUpload } from '../../src/contracts/account/index.ts';
import {
  base64ToBytes,
  isImageBytes,
  stripDataUrl,
  toArrayBuffer,
} from '../../src/features/account/photoBytes.ts';
import { createSupabaseProfile } from '../../src/features/account/profileApi.ts';

const user = 'demo-user-001';
const session = { userId: user, email: 'demo@dressipe.app', accessToken: 'jwt', isDemo: false };
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const jpegBase64 = Buffer.from(jpeg).toString('base64');
const notFound = Buffer.from('File not found').toString('base64');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const row = (changes = {}) => ({
  id: 'p-1',
  user_id: user,
  style_tags: ['casual'],
  city: null,
  body_photo_path: null,
  avatar_path: null,
  consent: { acceptedAt: '2026-12-10T09:00:00Z', version: CONSENT_VERSION, adultConfirmed: true },
  ...changes,
});

/** Records storage uploads; reading the local file URI fails like on Expo Go. */
function profileWith({ fileResponse } = {}) {
  const uploads = [];
  const fileReads = [];
  const fetcher = async (url, init = {}) => {
    const target = String(url);
    if (target.startsWith('file:')) {
      fileReads.push(target);
      return fileResponse ? fileResponse() : new Response('File not found', { status: 404 });
    }
    if (target.includes('/storage/') && init.method === 'POST') {
      uploads.push({ url: target, body: init.body, headers: init.headers });
      return json({ Key: 'ok' });
    }
    if (init.method === 'PATCH') return json([row(JSON.parse(init.body))]);
    return json([row()]);
  };
  const profile = createSupabaseProfile({
    url: 'https://project.supabase.co',
    publishableKey: 'pk',
    fetcher,
    session: async () => session,
    now: () => new Date('2026-12-10T10:00:00Z'),
  });
  return { profile, uploads, fileReads };
}

const photo = (extra = {}) => ({
  uri: 'file:///cache/ImageManipulator/photo.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: jpeg.length,
  ...extra,
});

test('base64ToBytes decodes like Buffer, with or without a data URL prefix', () => {
  for (const length of [1, 2, 3, 4, 5, 64, 257]) {
    const source = Uint8Array.from({ length }, (_, i) => (i * 53 + 7) % 256);
    const encoded = Buffer.from(source).toString('base64');
    assert.deepEqual(base64ToBytes(encoded), source);
    assert.deepEqual(base64ToBytes('data:image/jpeg;base64,' + encoded), source);
  }
  assert.equal(stripDataUrl('data:image/jpeg;base64,QUJD\n'), 'QUJD');
  assert.throws(() => base64ToBytes('no es base64!'));
  const copy = toArrayBuffer(jpeg.subarray(2));
  assert.deepEqual(new Uint8Array(copy), jpeg.subarray(2));
});

test('isImageBytes accepts JPEG, PNG and WebP and rejects the «File not found» text', () => {
  assert.equal(isImageBytes(jpeg), true);
  assert.equal(isImageBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d])), true);
  assert.equal(isImageBytes(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')), true);
  assert.equal(isImageBytes(base64ToBytes(notFound)), false);
  assert.equal(isImageBytes(new Uint8Array()), false);
});

test('parseBodyPhotoUpload keeps the base64 bytes and refuses ones over 4 MB', () => {
  assert.equal(parseBodyPhotoUpload(photo({ base64: jpegBase64 })).base64, jpegBase64);
  assert.equal('base64' in parseBodyPhotoUpload(photo()), false);
  assert.throws(() => parseBodyPhotoUpload(photo({ base64: 'A'.repeat(6 * 1024 * 1024) })), {
    code: 'PHOTO_TOO_LARGE',
  });
});

for (const [name, upload] of [
  ['uploadBodyPhoto', (p, input) => p.uploadBodyPhoto(input)],
  ['uploadAvatar', (p, input) => p.uploadAvatar(input)],
]) {
  test(name + ' uploads the JPEG bytes without re-reading the file URI', async () => {
    const { profile, uploads, fileReads } = profileWith();
    await upload(profile, photo({ base64: jpegBase64 }));
    assert.equal(fileReads.length, 0);
    assert.equal(uploads.length, 1);
    assert.ok(uploads[0].body instanceof ArrayBuffer);
    assert.deepEqual(new Uint8Array(uploads[0].body), jpeg);
    assert.equal(uploads[0].headers['Content-Type'], 'image/jpeg');
  });

  test(name + ' never stores «File not found» or an empty file as the photo', async () => {
    const attempts = [
      // Old path: the file URI answers with a text error (what happened on Expo Go).
      () => profileWith(),
      // Empty image file.
      () => profileWith({ fileResponse: () => new Response(new Blob([], { type: 'image/jpeg' })) }),
    ];
    for (const make of attempts) {
      const { profile, uploads } = make();
      await assert.rejects(() => upload(profile, photo()), { code: 'INVALID_INPUT' });
      assert.equal(uploads.length, 0);
    }
    const { profile, uploads } = profileWith();
    await assert.rejects(() => upload(profile, photo({ base64: notFound })), {
      code: 'INVALID_INPUT',
    });
    assert.equal(uploads.length, 0);
  });
}

test('body photo and avatar compression return the base64 bytes for the upload', () => {
  const source = (file) =>
    readFileSync(new URL('../../src/features/account/' + file, import.meta.url), 'utf8');
  for (const file of ['bodyPhotoImage.ts', 'avatarImage.ts']) {
    assert.match(source(file), /base64: stripDataUrl\(saved\.base64 \?\? ''\)/, file);
  }
});
