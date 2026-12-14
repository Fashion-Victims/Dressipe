import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../../contracts/manifest.json' with { type: 'json' };
import { routeFor } from '../../contracts/reference.mjs';
import {
  BODY_PHOTO_BUCKET,
  CONSENT_VERSION,
  DOMAIN_A_BUCKETS,
  hasValidConsent,
  parseBodyPhotoUpload,
  parseCity,
  parseProfile,
  parseProfileUpdate,
} from '../../src/contracts/account/index.ts';
import {
  canTryOn,
  parseTryon,
  parseTryonRequest,
  toSaveLookRequest,
} from '../../src/contracts/tryon/index.ts';
import {
  completeProfile,
  emptyProfile,
  profileStates,
} from '../../src/features/account/fixtures.ts';
import { fixtureGarments, readyTryons, tryonStates } from '../../src/features/tryon/fixtures.ts';

const user = 'demo-user-001';
const code = (expected) => (error) => {
  assert.equal(error.code, expected);
  return true;
};

test('domain A owns exactly the tables, buckets and routes of manifest 1.1', () => {
  assert.equal(manifest.version, '1.1');
  assert.deepEqual(manifest.ownership.A, ['profiles', 'tryons']);
  assert.deepEqual([...DOMAIN_A_BUCKETS], manifest.assetBuckets.A);
  assert.equal(manifest.routeIds.tryon, 'outfitId');
  assert.equal(routeFor('tryon', 'demo-outfit-001'), '/tryon/demo-outfit-001');
  assert.equal(routeFor('authCallback'), '/auth/callback');
  assert.equal(routeFor('resetPassword'), '/auth/reset-password');
});

test('fixtures match the ProfileRef agreement (#1) and cover the four UI states', () => {
  assert.deepEqual(parseProfile(completeProfile, user), completeProfile);
  assert.deepEqual(parseProfile(emptyProfile, user), emptyProfile);
  assert.deepEqual(Object.keys(profileStates).sort(), ['empty', 'error', 'loading', 'success']);
  assert.deepEqual(Object.keys(tryonStates).sort(), ['empty', 'error', 'loading', 'success']);
  for (const tryon of readyTryons) assert.deepEqual(parseTryon(tryon, user), tryon);
});

test('a v1 profile with only bodyPhotoPath gets the v1.1 AssetRef', () => {
  const { bodyPhotoAsset, ...v1 } = completeProfile;
  const parsed = parseProfile(v1, user);
  assert.deepEqual(parsed.bodyPhotoAsset, { bucket: BODY_PHOTO_BUCKET, path: v1.bodyPhotoPath });
  assert.equal(parsed.bodyPhotoPath, v1.bodyPhotoPath);
});

test('profiles of other users and unsafe photo paths are rejected', () => {
  assert.throws(() => parseProfile(completeProfile, 'other-user'), code('FORBIDDEN'));
  for (const bodyPhotoPath of [
    'other/body.png',
    'https://cdn.example/body.png',
    user + '/../other/body.png',
    user + '/a%2e%2e/b.png',
    user + '/',
  ]) {
    assert.throws(
      () => parseProfile({ ...completeProfile, bodyPhotoPath }, user),
      code('FORBIDDEN_ASSET'),
    );
  }
});

test('the client cannot set userId or bodyPhotoPath through updateProfile', () => {
  assert.throws(() => parseProfileUpdate({ userId: 'x' }), code('INVALID_INPUT'));
  assert.throws(
    () => parseProfileUpdate({ bodyPhotoPath: user + '/x.png' }),
    code('INVALID_INPUT'),
  );
  assert.deepEqual(parseProfileUpdate({ styleTags: ['Casual', 'casual'] }), {
    styleTags: ['casual'],
  });
});

test('cities and consent are validated', () => {
  assert.deepEqual(
    parseCity({ name: 'Roses', latitude: 42.26, longitude: 3.17, countryCode: 'es' }),
    {
      name: 'Roses',
      latitude: 42.26,
      longitude: 3.17,
      countryCode: 'ES',
    },
  );
  assert.throws(() => parseCity({ name: 'X', latitude: 91, longitude: 0 }));
  assert.equal(hasValidConsent(completeProfile.consent), true);
  assert.equal(hasValidConsent({ ...completeProfile.consent, adultConfirmed: false }), false);
  assert.equal(hasValidConsent({ ...completeProfile.consent, version: 'old' }), false);
  assert.equal(CONSENT_VERSION, completeProfile.consent.version);
});

test('body photos must be an image of at most 4 MB', () => {
  const ok = { uri: 'file:///photo.jpg', mimeType: 'image/jpeg', sizeBytes: 1024 };
  assert.deepEqual(parseBodyPhotoUpload(ok), ok);
  assert.throws(
    () => parseBodyPhotoUpload({ ...ok, mimeType: 'image/gif' }),
    code('INVALID_INPUT'),
  );
  assert.throws(
    () => parseBodyPhotoUpload({ ...ok, sizeBytes: 5 * 1024 * 1024 }),
    code('PHOTO_TOO_LARGE'),
  );
});

test('TryonRequest only accepts outfitId and unique garmentIds', () => {
  assert.deepEqual(parseTryonRequest({ outfitId: 'o', garmentIds: ['a', 'b'] }), {
    outfitId: 'o',
    garmentIds: ['a', 'b'],
  });
  assert.throws(() => parseTryonRequest({ garmentIds: [] }), code('INVALID_INPUT'));
  assert.throws(() => parseTryonRequest({ garmentIds: ['a', 'a'] }), code('INVALID_INPUT'));
  assert.throws(
    () => parseTryonRequest({ garmentIds: ['a'], userId: user }),
    code('INVALID_INPUT'),
  );
  assert.throws(
    () => parseTryonRequest({ garmentIds: ['a', 'b', 'c', 'd', 'e'] }),
    code('INVALID_INPUT'),
  );
});

test('TryonRef: ready needs an image, failures get an error code, images stay in tryon-images', () => {
  const base = { id: 't', userId: user, garmentId: 'g', status: 'ready' };
  assert.throws(() => parseTryon(base, user), code('INVALID_DATA'));
  assert.equal(parseTryon({ ...base, status: 'rejected' }).errorCode, 'GARMENT_REJECTED');
  assert.equal(parseTryon({ ...base, status: 'error' }).errorCode, 'PROVIDER_ERROR');
  assert.throws(
    () =>
      parseTryon(
        {
          ...base,
          imagePath: user + '/x.png',
          asset: { bucket: 'body-photos', path: user + '/x.png' },
        },
        user,
      ),
    code('FORBIDDEN_ASSET'),
  );
  assert.throws(() => parseTryon({ ...base, status: 'lost' }), code('INVALID_DATA'));
});

test('only ready, own, tryonable, non-archived garments can be tried on (#25)', () => {
  const [top, , shoes, foreign] = fixtureGarments;
  assert.equal(canTryOn(top, user), true);
  assert.equal(canTryOn(shoes, user), false);
  assert.equal(canTryOn(foreign, user), false);
  assert.equal(canTryOn({ ...top, archived: true }, user), false);
  assert.equal(canTryOn({ ...top, status: 'pending' }, user), false);
});

test('A builds a SaveLookRequest for D with only ready images', () => {
  assert.deepEqual(toSaveLookRequest(readyTryons, 'demo-outfit-001'), {
    outfitId: 'demo-outfit-001',
    garmentIds: ['demo-garment-top-001'],
    imagePaths: ['demo-user-001/tryon-demo.jpeg'],
  });
  assert.throws(() => toSaveLookRequest([readyTryons[1]]), code('INVALID_INPUT'));
});

test('the US-01.1 demo store profile satisfies the kit contract and consent version', async () => {
  const { createDemoAccountStore, DEMO_EMAIL, DEMO_PASSWORD } =
    await import('../../src/features/account/demoAccount.ts');
  const store = createDemoAccountStore();
  await store.signIn({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
  const profile = await store.getProfile();
  assert.equal(parseProfile(profile, user).userId, user);
  assert.equal(hasValidConsent(profile.consent), true);
});
