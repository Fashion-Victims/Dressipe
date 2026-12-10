/**
 * Producer and consumer scenarios in isolation: A publishes its ports with the
 * Result<T> envelope and consumes B, C and D through local doubles.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { consumePublicAccount, publishAccountPort } from '../../src/contracts/account/ports.ts';
import { consumePublicTryon, publishTryonPort } from '../../src/contracts/tryon/ports.ts';
import { toSaveLookRequest } from '../../src/contracts/tryon/index.ts';
import { createMockAccount } from '../../src/features/account/mock.ts';
import { createFakeGeocoding } from '../../src/features/account/doubles.ts';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../../src/features/account/fixtures.ts';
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

function setup(accountOptions = {}, tryonOptions = {}) {
  const account = createMockAccount(accountOptions);
  const tryon = createMockTryon({
    profile: () => account.getProfile(),
    garments: createFakeGarments(),
    outfits: createFakeOutfits(),
    ...tryonOptions,
  });
  return { account, tryon };
}

async function pollUntilDone(port, id) {
  for (let i = 0; i < 10; i++) {
    const current = await port.getTryon(id);
    if (['ready', 'rejected', 'error'].includes(current.status)) return current;
  }
  throw new Error('never finished');
}

test('producer: account operations keep the Result envelope, including errors', async () => {
  const sessions = [];
  const port = publishAccountPort(
    createMockAccount({ signedIn: false, onSession: (s) => sessions.push(s?.userId ?? null) }),
  );
  const bad = await port.signIn({ email: DEMO_EMAIL, password: 'wrong-password' });
  assert.deepEqual(bad, {
    ok: false,
    error: {
      code: 'INVALID_CREDENTIALS',
      message: 'El email o la contraseña no son correctos.',
      retryable: false,
    },
  });
  const noSession = await port.getProfile();
  assert.equal(noSession.ok, false);
  assert.equal(noSession.error.code, 'SESSION_REQUIRED');

  const ok = await port.signIn({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.userId, 'demo-user-001');
  assert.equal((await port.signOut()).ok, true);
  assert.deepEqual(sessions, ['demo-user-001', null]);
});

test('producer: error scenario returns retryable failures for every operation', async () => {
  const port = publishAccountPort(createMockAccount({ scenario: 'error' }));
  for (const call of [
    () => port.getProfile(),
    () => port.signOut(),
    () => port.updateProfile({}),
  ]) {
    const out = await call();
    assert.equal(out.ok, false);
    assert.equal(out.error.retryable, true);
  }
});

test('onboarding: empty profile → style and city (C double) → consent → body photo', async () => {
  const account = consumePublicAccount(
    publishAccountPort(createMockAccount({ scenario: 'empty' })),
  );
  const empty = await account.getProfile();
  assert.deepEqual(
    [empty.styleTags, empty.city, empty.consent, empty.bodyPhotoPath],
    [[], null, null, null],
  );

  const cities = await createFakeGeocoding().searchCities('ROSES');
  assert.equal(cities.ok, true);
  const withCity = await account.updateProfile({ styleTags: ['casual'], city: cities.data[0] });
  assert.equal(withCity.city.name, 'Roses');

  await assert.rejects(() => account.uploadBodyPhoto(photo), { code: 'CONSENT_REQUIRED' });
  await assert.rejects(
    () =>
      account.updateProfile({
        consent: { acceptedAt: '2026-12-10T09:00:00Z', version: '2026-12', adultConfirmed: false },
      }),
    { code: 'CONSENT_REQUIRED' },
  );
  await account.updateProfile({
    consent: { acceptedAt: '2026-12-10T09:00:00Z', version: '2026-12', adultConfirmed: true },
  });
  const done = await account.uploadBodyPhoto(photo);
  assert.match(done.bodyPhotoPath, /^demo-user-001\/body-.+\.jpg$/);
  assert.deepEqual(done.bodyPhotoAsset, { bucket: 'body-photos', path: done.bodyPhotoPath });

  const removed = await account.deleteBodyPhoto();
  assert.equal(removed.bodyPhotoPath, null);
});

test('C double: geocoding failure surfaces as a retryable Result', async () => {
  const out = await createFakeGeocoding({ fail: true }).searchCities('Bar');
  assert.equal(out.ok, false);
  assert.equal(out.error.retryable, true);
  assert.deepEqual((await createFakeGeocoding().searchCities('m')).data, []);
  assert.equal((await createFakeGeocoding().searchCities('malaga')).data[0].name, 'Málaga');
});

test('deleteAccount removes profile, photos and session', async () => {
  const account = createMockAccount();
  await account.deleteAccount();
  const state = account.inspect();
  assert.deepEqual([state.session, state.profile, state.storedPhotos], [null, null, []]);
  await assert.rejects(() => account.getProfile(), { code: 'SESSION_REQUIRED' });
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

  const { account, tryon } = setup();
  await account.deleteBodyPhoto();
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
