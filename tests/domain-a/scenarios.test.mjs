/**
 * Producer and consumer scenarios in isolation: A publishes its ports with the
 * Result<T> envelope and consumes B, C and D through local doubles.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumePublicProfile,
  publishAccountPort,
  publishProfilePort,
} from '../../src/contracts/account/ports.ts';
import { consumePublicTryon, publishTryonPort } from '../../src/contracts/tryon/ports.ts';
import { toSaveLookRequest } from '../../src/contracts/tryon/index.ts';
import { CONSENT_VERSION } from '../../src/contracts/account/index.ts';
import { createMockProfile } from '../../src/features/account/mock.ts';
import { createFakeGeocoding } from '../../src/features/account/doubles.ts';
import {
  DEMO_EMAIL,
  DEMO_PASSWORD,
  createDemoAccountStore,
} from '../../src/features/account/demoAccount.ts';
import { createMockTryon } from '../../src/features/tryon/mock.ts';
import {
  createFakeGarments,
  createFakeLookSaver,
  createFakeOutfits,
} from '../../src/features/tryon/doubles.ts';
import {
  DEMO_BOTTOM_ID,
  DEMO_OUTFIT_ID,
  DEMO_SHOES_ID,
  DEMO_TOP_ID,
} from '../../src/features/tryon/fixtures.ts';

const photo = { uri: 'file:///body.jpg', mimeType: 'image/jpeg', sizeBytes: 200_000 };
const consent = (adultConfirmed) => ({
  acceptedAt: '2026-12-10T09:00:00Z',
  version: CONSENT_VERSION,
  adultConfirmed,
});

function setup(profileOptions = {}, tryonOptions = {}) {
  const profile = createMockProfile(profileOptions);
  const tryon = createMockTryon({
    profile: () => profile.getProfile(),
    garments: createFakeGarments(),
    outfits: createFakeOutfits(),
    ...tryonOptions,
  });
  return { profile, tryon };
}

async function pollUntilDone(port, id) {
  for (let i = 0; i < 10; i++) {
    const current = await port.getTryon(id);
    if (['ready', 'rejected', 'error'].includes(current.status)) return current;
  }
  throw new Error('never finished');
}

test('producer: auth (US-01.1 demo store) keeps the Result envelope, including errors', async () => {
  const port = publishAccountPort(createDemoAccountStore());
  const bad = await port.signIn({ email: DEMO_EMAIL, password: 'wrong-password' });
  assert.equal(bad.ok, false);
  assert.equal(bad.error.code, 'INVALID_CREDENTIALS');
  assert.equal(typeof bad.error.retryable, 'boolean');

  const ok = await port.signIn({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.userId, 'demo-user-001');
  assert.equal((await port.signOut()).ok, true);
});

test('producer: profile requires the injected session and maps errors to Result', async () => {
  const account = createDemoAccountStore();
  const port = publishProfilePort(createMockProfile({ session: () => account.getSession() }));
  const noSession = await port.getProfile();
  assert.deepEqual([noSession.ok, noSession.error.code], [false, 'SESSION_REQUIRED']);

  await account.signIn({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
  const ok = await port.getProfile();
  assert.equal(ok.ok, true);
  assert.equal(ok.data.userId, 'demo-user-001');

  const failing = publishProfilePort(createMockProfile({ scenario: 'error' }));
  for (const call of [() => failing.getProfile(), () => failing.updateProfile({})]) {
    const out = await call();
    assert.equal(out.ok, false);
    assert.equal(out.error.retryable, true);
  }
});

test('onboarding: empty profile → style and city (C double) → consent → body photo', async () => {
  const profile = consumePublicProfile(
    publishProfilePort(createMockProfile({ scenario: 'empty' })),
  );
  const empty = await profile.getProfile();
  assert.deepEqual(
    [empty.styleTags, empty.city, empty.consent, empty.bodyPhotoPath],
    [[], null, null, null],
  );

  const cities = await createFakeGeocoding().searchCities('ROSES');
  assert.equal(cities.ok, true);
  const withCity = await profile.updateProfile({ styleTags: ['casual'], city: cities.data[0] });
  assert.equal(withCity.city.name, 'Roses');

  await assert.rejects(() => profile.uploadBodyPhoto(photo), { code: 'CONSENT_REQUIRED' });
  await assert.rejects(() => profile.updateProfile({ consent: consent(false) }), {
    code: 'CONSENT_REQUIRED',
  });
  await profile.updateProfile({ consent: consent(true) });
  const done = await profile.uploadBodyPhoto(photo);
  assert.match(done.bodyPhotoPath, /^demo-user-001\/body-.+\.jpg$/);
  assert.deepEqual(done.bodyPhotoAsset, { bucket: 'body-photos', path: done.bodyPhotoPath });

  const removed = await profile.deleteBodyPhoto();
  assert.equal(removed.bodyPhotoPath, null);
});

test('C double: geocoding failure surfaces as a retryable Result', async () => {
  const out = await createFakeGeocoding({ fail: true }).searchCities('Bar');
  assert.equal(out.ok, false);
  assert.equal(out.error.retryable, true);
  assert.deepEqual((await createFakeGeocoding().searchCities('m')).data, []);
  assert.equal((await createFakeGeocoding().searchCities('malaga')).data[0].name, 'Málaga');
});

test('deleteAccount removes profile and photos; later calls need a new session', async () => {
  const profile = createMockProfile();
  await profile.deleteAccount();
  const state = profile.inspect();
  assert.deepEqual([state.profile, state.storedPhotos, state.deleted], [null, [], true]);
  await assert.rejects(() => profile.getProfile(), { code: 'SESSION_REQUIRED' });
});

test('consumer: try-on an outfit (B and C doubles) → poll → ready image → D save request', async () => {
  const { tryon } = setup();
  const port = consumePublicTryon(publishTryonPort(tryon));
  const created = await port.createTryon({
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID],
  });
  assert.equal(created.length, 2);
  assert.ok(created.every((item) => item.status === 'pending' && item.outfitId === DEMO_OUTFIT_ID));

  const finished = [];
  for (const item of created) finished.push(await pollUntilDone(port, item.id));
  assert.ok(finished.every((item) => item.status === 'ready'));
  assert.ok(finished.every((item) => item.asset.bucket === 'tryon-images'));

  const saver = createFakeLookSaver();
  const sent = await saver.openSaveLook(toSaveLookRequest(finished, DEMO_OUTFIT_ID));
  assert.equal(sent.ok, true);
  assert.deepEqual(saver.received[0].garmentIds, [DEMO_TOP_ID, DEMO_BOTTOM_ID]);
});

test('try-on errors: consent, body photo, not tryonable, foreign, outside outfit, quota', async () => {
  const noConsent = setup({ scenario: 'empty' }).tryon;
  await assert.rejects(() => noConsent.createTryon({ garmentIds: [DEMO_TOP_ID] }), {
    code: 'CONSENT_REQUIRED',
  });

  const { profile, tryon } = setup();
  await profile.deleteBodyPhoto();
  await assert.rejects(() => tryon.createTryon({ garmentIds: [DEMO_TOP_ID] }), {
    code: 'BODY_PHOTO_REQUIRED',
  });

  const ok = setup({}, { credits: 1 }).tryon;
  await assert.rejects(() => ok.createTryon({ garmentIds: [DEMO_SHOES_ID] }), {
    code: 'GARMENT_NOT_TRYONABLE',
  });
  await assert.rejects(() => ok.createTryon({ garmentIds: ['other-user-garment-001'] }), {
    code: 'FORBIDDEN',
  });
  await assert.rejects(() => ok.createTryon({ garmentIds: ['missing'] }), { code: 'NOT_FOUND' });
  await assert.rejects(
    () => ok.createTryon({ outfitId: DEMO_OUTFIT_ID, garmentIds: ['other-user-garment-001'] }),
    { code: 'INVALID_INPUT' },
  );
  assert.equal(ok.creditsLeft(), 1, 'rejected requests do not spend credits');
  await assert.rejects(() => ok.createTryon({ garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID] }), {
    code: 'QUOTA_EXCEEDED',
  });
});

test('provider rejection and outage end in terminal states with error codes', async () => {
  const rejecting = setup({}, { rejectGarmentIds: [DEMO_BOTTOM_ID] }).tryon;
  const [top, bottom] = await rejecting.createTryon({ garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID] });
  assert.equal((await pollUntilDone(rejecting, top.id)).status, 'ready');
  const rejected = await pollUntilDone(rejecting, bottom.id);
  assert.deepEqual([rejected.status, rejected.errorCode], ['rejected', 'GARMENT_REJECTED']);

  const down = setup({}, { providerDown: true }).tryon;
  const [job] = await down.createTryon({ garmentIds: [DEMO_TOP_ID] });
  const failed = await pollUntilDone(down, job.id);
  assert.deepEqual([failed.status, failed.errorCode], ['error', 'PROVIDER_ERROR']);

  const pub = publishTryonPort(down);
  const missing = await pub.getTryon('nope');
  assert.deepEqual([missing.ok, missing.error.code], [false, 'NOT_FOUND']);
});
