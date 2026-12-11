// US-03 (#16): "Your try-on photo" onboarding — consent 18+, body photo, retry and delete.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BODY_PHOTO_MAX_BYTES,
  CONSENT_VERSION,
  DomainError,
} from '../../src/contracts/account/index.ts';
import { demoSession } from '../../src/features/account/fixtures.ts';
import { createMockProfile } from '../../src/features/account/mock.ts';
import {
  createFakeBodyCheck,
  createSupabaseBodyCheck,
} from '../../src/features/account/bodyPhotoCheckApi.ts';
import {
  BODY_PHOTO_MAX_DIMENSION,
  BODY_PHOTO_NEXT_ROUTE,
  base64ByteLength,
  bodyPhotoDraftFromProfile,
  canFinish,
  checkPickedPhoto,
  consentFor,
  emptyBodyPhotoDraft,
  finishBodyPhoto,
  fitsBodyPhotoLimit,
  photoStatus,
  planBodyPhotoResize,
  removeBodyPhoto,
  validatePickedPhoto,
} from '../../src/features/account/bodyPhotoOnboarding.ts';

const newUser = { ...demoSession, userId: 'user-new-003', email: 'new@dressipe.test' };
const freshProfile = () => createMockProfile({ session: async () => newUser });
const mine = (profile) =>
  profile.inspect().storedPhotos.filter((path) => path.startsWith(newUser.userId + '/'));
const now = () => new Date('2026-12-11T10:00:00.000Z');
const portrait = { uri: 'file:///photo.jpg', width: 1200, height: 2000, mimeType: 'image/jpeg' };
const verified = { ...portrait, verified: true };
const prepared = async () => ({
  uri: 'file:///small.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 900_000,
});
const checked = { ...emptyBodyPhotoDraft, adultConfirmed: true, photoConsent: true };

test('Finish needs both boxes, as in the mockup', () => {
  assert.equal(canFinish(emptyBodyPhotoDraft), false);
  assert.equal(canFinish({ ...emptyBodyPhotoDraft, adultConfirmed: true }), false);
  assert.equal(canFinish({ ...emptyBodyPhotoDraft, photoConsent: true }), false);
  assert.equal(canFinish(checked), true);
});

test('photo states: empty, picked and saved', () => {
  assert.equal(photoStatus(emptyBodyPhotoDraft), 'empty');
  assert.equal(photoStatus({ ...emptyBodyPhotoDraft, hasSavedPhoto: true }), 'saved');
  assert.equal(
    photoStatus({ ...emptyBodyPhotoDraft, hasSavedPhoto: true, photo: portrait }),
    'picked',
  );
});

test('invalid photos are rejected with a clear reason', () => {
  assert.deepEqual(validatePickedPhoto(portrait), portrait);
  const reasons = [
    { ...portrait, mimeType: 'video/mp4' },
    { ...portrait, width: 200, height: 400 },
    { ...portrait, width: 2000, height: 1200 },
    { ...portrait, width: 0 },
  ];
  for (const photo of reasons) {
    assert.throws(
      () => validatePickedPhoto(photo),
      (error) => error instanceof DomainError && error.code === 'INVALID_PHOTO',
    );
  }
});

test('compression plan keeps the ratio and the 4 MB limit', () => {
  assert.equal(planBodyPhotoResize(1080, 1920), null);
  assert.deepEqual(planBodyPhotoResize(3024, 4032), { height: BODY_PHOTO_MAX_DIMENSION });
  assert.deepEqual(planBodyPhotoResize(4032, 3024), { width: BODY_PHOTO_MAX_DIMENSION });
  assert.equal(base64ByteLength('data:image/jpeg;base64,AAAA'), 3);
  assert.equal(base64ByteLength('AAA='), 2);
  assert.equal(fitsBodyPhotoLimit(BODY_PHOTO_MAX_BYTES), true);
  assert.equal(fitsBodyPhotoLimit(BODY_PHOTO_MAX_BYTES + 1), false);
  assert.equal(fitsBodyPhotoLimit(0), false);
});

test('consent is 18+, current version and timestamped', () => {
  assert.deepEqual(consentFor(now()), {
    acceptedAt: '2026-12-11T10:00:00.000Z',
    version: CONSENT_VERSION,
    adultConfirmed: true,
  });
});

test('finishing without a photo saves the consent and goes to Today', async () => {
  const profile = freshProfile();
  const outcome = await finishBodyPhoto(profile, checked, prepared, now);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.next, BODY_PHOTO_NEXT_ROUTE);
  const saved = await profile.getProfile();
  assert.equal(saved.consent.adultConfirmed, true);
  assert.equal(saved.bodyPhotoPath, null);
});

test('finishing with a photo stores it in the user folder of the private bucket', async () => {
  const profile = freshProfile();
  const outcome = await finishBodyPhoto(profile, { ...checked, photo: verified }, prepared, now);
  assert.equal(outcome.ok, true);
  const saved = await profile.getProfile();
  assert.match(saved.bodyPhotoPath, /^user-new-003\/body-.+\.jpg$/);
  assert.deepEqual(saved.bodyPhotoAsset, { bucket: 'body-photos', path: saved.bodyPhotoPath });
  assert.deepEqual(mine(profile), [saved.bodyPhotoPath]);
});

test('without both boxes nothing is saved', async () => {
  const profile = freshProfile();
  const outcome = await finishBodyPhoto(
    profile,
    { ...checked, photoConsent: false },
    prepared,
    now,
  );
  assert.equal(outcome.ok, false);
  assert.equal(outcome.failure.code, 'CONSENT_REQUIRED');
  assert.equal((await profile.getProfile()).consent, null);
});

test('a failed upload keeps the consent and can be retried', async () => {
  const profile = freshProfile();
  let attempts = 0;
  const flaky = async (photo) => {
    attempts += 1;
    if (attempts === 1) throw new DomainError('NETWORK', 'Sin conexión.', true);
    return prepared(photo);
  };
  const draft = { ...checked, photo: verified };
  const first = await finishBodyPhoto(profile, draft, flaky, now);
  assert.equal(first.ok, false);
  assert.equal(first.failure.retryable, true);
  assert.equal(first.profile.consent.adultConfirmed, true);
  const retry = await finishBodyPhoto(profile, draft, flaky, now);
  assert.equal(retry.ok, true);
  assert.ok((await profile.getProfile()).bodyPhotoPath);
});

test('a photo over 4 MB is refused by the contract', async () => {
  const profile = freshProfile();
  const huge = async () => ({
    uri: 'file:///big.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: BODY_PHOTO_MAX_BYTES + 1,
  });
  const outcome = await finishBodyPhoto(profile, { ...checked, photo: verified }, huge, now);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.failure.code, 'PHOTO_TOO_LARGE');
});

test('deleting the photo removes the file and the path; the screen shows empty again', async () => {
  const profile = freshProfile();
  await finishBodyPhoto(profile, { ...checked, photo: verified }, prepared, now);
  assert.equal(photoStatus(bodyPhotoDraftFromProfile(await profile.getProfile())), 'saved');
  const removed = await removeBodyPhoto(profile);
  assert.equal(removed.ok, true);
  assert.equal(removed.profile.bodyPhotoPath, null);
  assert.deepEqual(mine(profile), []);
  assert.equal(photoStatus(bodyPhotoDraftFromProfile(removed.profile)), 'empty');
});

test('coming back pre-checks the boxes when consent is already saved', async () => {
  const profile = freshProfile();
  assert.deepEqual(bodyPhotoDraftFromProfile(await profile.getProfile()), emptyBodyPhotoDraft);
  await finishBodyPhoto(profile, checked, prepared, now);
  const draft = bodyPhotoDraftFromProfile(await profile.getProfile());
  assert.equal(canFinish(draft), true);
});

test('profile errors become a retryable failure, not a crash', async () => {
  const profile = createMockProfile({ scenario: 'error' });
  const outcome = await finishBodyPhoto(profile, checked, prepared, now);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.failure.retryable, true);
  const removed = await removeBodyPhoto(profile);
  assert.equal(removed.ok, false);
});

test('screen 3 is wired: route, pose guide, consent boxes and Spanish copy', () => {
  const route = readFileSync(
    new URL('../../src/app/onboarding/body-photo.tsx', import.meta.url),
    'utf8',
  );
  assert.match(route, /BodyPhotoScreen/);
  assert.doesNotMatch(route, /PlaceholderScreen/);
  const screen = readFileSync(
    new URL('../../src/features/account/BodyPhotoScreen.tsx', import.meta.url),
    'utf8',
  );
  for (const text of [
    'Paso 3 de 3',
    'Ponte recta dentro del marco',
    'Hacer foto',
    'Subir de la galería',
    'Tengo 18 años o más',
    'Política de privacidad',
    'Reintentar',
    'Borrar foto',
  ]) {
    assert.ok(screen.includes(text), text);
  }
  assert.doesNotMatch(screen, /style=\{\(\{\s*pressed/, 'no Pressable style callbacks (native)');
});

const copy = async () => ({ imageBase64: 'AAAA', mimeType: 'image/jpeg' });

test('a selfie is rejected by the full-body check with a clear reason', async () => {
  const checker = createFakeBodyCheck({ result: { accepted: false, reason: 'NOT_FULL_BODY' } });
  const outcome = await checkPickedPhoto(portrait, checker, copy);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.failure.code, 'INVALID_PHOTO');
  assert.match(outcome.failure.message, /cabeza a los pies/);
  assert.equal(outcome.failure.retryable, false);
});

test('an accepted photo is marked as checked; size rules run before the check', async () => {
  const outcome = await checkPickedPhoto(portrait, createFakeBodyCheck(), copy);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.photo.verified, true);
  let called = false;
  const spy = { check: async () => ((called = true), { accepted: true }) };
  const landscape = await checkPickedPhoto({ ...portrait, width: 2000, height: 1200 }, spy, copy);
  assert.equal(landscape.ok, false);
  assert.equal(called, false);
});

test('a check service error can be retried', async () => {
  const outcome = await checkPickedPhoto(portrait, createFakeBodyCheck({ fail: true }), copy);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.failure.retryable, true);
});

test('Finish refuses a photo that skipped the check', async () => {
  const outcome = await finishBodyPhoto(
    freshProfile(),
    { ...checked, photo: portrait },
    prepared,
    now,
  );
  assert.equal(outcome.ok, false);
  assert.equal(outcome.failure.code, 'PHOTO_NOT_CHECKED');
});

test('live check client sends the session and reads the function envelope', async () => {
  const calls = [];
  const replies = [
    { ok: true, data: { accepted: false, reason: 'MULTIPLE_PEOPLE' } },
    { ok: false, error: { code: 'AI_UNAVAILABLE', message: 'Caído.', retryable: true } },
  ];
  const client = createSupabaseBodyCheck({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    session: async () => ({ ...newUser, accessToken: 'token-1' }),
    fetcher: async (url, init) => {
      calls.push({ url, init });
      const body = replies.shift();
      return new Response(JSON.stringify(body), { status: body.ok ? 200 : 502 });
    },
  });
  assert.deepEqual(await client.check({ imageBase64: 'AAAA', mimeType: 'image/jpeg' }), {
    accepted: false,
    reason: 'MULTIPLE_PEOPLE',
  });
  assert.equal(calls[0].url, 'https://project.supabase.co/functions/v1/check-body-photo');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer token-1');
  await assert.rejects(
    client.check({ imageBase64: 'AAAA', mimeType: 'image/jpeg' }),
    (error) => error.code === 'AI_UNAVAILABLE' && error.retryable === true,
  );
});
