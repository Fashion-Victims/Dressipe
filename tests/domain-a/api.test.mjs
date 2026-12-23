/**
 * Real adapters against a simulated fetch. This proves request shape, mapping and
 * error handling — not RLS, real auth or a real Clothsy call (see #90 and #83).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseProfile, mapProfileRow } from '../../src/features/account/profileApi.ts';
import { createSupabaseTryon } from '../../src/features/tryon/api.ts';
import { createProfileRuntime } from '../../src/features/account/profileRuntime.ts';
import { createTryonRuntime } from '../../src/features/tryon/runtime.ts';
import { CONSENT_VERSION } from '../../src/contracts/account/index.ts';

const user = 'demo-user-001';
const session = { userId: user, email: 'demo@dressipe.app', accessToken: 'jwt', isDemo: false };
const base = 'https://project.supabase.co';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const consent = {
  acceptedAt: '2026-12-10T09:00:00Z',
  version: CONSENT_VERSION,
  adultConfirmed: true,
};
const row = (changes = {}) => ({
  id: 'p-1',
  user_id: user,
  style_tags: ['casual'],
  city: { name: 'Roses', latitude: 42.26, longitude: 3.17 },
  body_photo_path: null,
  consent,
  ...changes,
});

function recorder(responder) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      body: init.body,
    });
    return responder(String(url), init, calls.length);
  };
  return { calls, fetcher };
}

const account = (fetcher, extra = {}) =>
  createSupabaseProfile({
    url: base,
    publishableKey: 'pk',
    fetcher,
    session: async () => session,
    now: () => new Date('2026-12-10T10:00:00Z'),
    ...extra,
  });

test('profile rows map snake_case → camelCase and stay scoped to the user', async () => {
  const { calls, fetcher } = recorder(() => json([row()]));
  const profile = await account(fetcher).getProfile();
  assert.deepEqual(profile.styleTags, ['casual']);
  assert.equal(profile.city.name, 'Roses');
  assert.match(calls[0].url, /\/rest\/v1\/profiles\?select=.*&user_id=eq\.demo-user-001/);
  assert.equal(calls[0].headers.Authorization, 'Bearer jwt');
  assert.equal(calls[0].headers.apikey, 'pk');
  assert.throws(() => mapProfileRow(row({ user_id: 'other' }), user), { code: 'FORBIDDEN' });
});

test('no session means SESSION_REQUIRED before any request', async () => {
  const { calls, fetcher } = recorder(() => json([row()]));
  await assert.rejects(() => account(fetcher, { session: async () => null }).getProfile(), {
    code: 'SESSION_REQUIRED',
  });
  assert.equal(calls.length, 0);
});

test('uploadBodyPhoto: needs consent, uploads to body-photos/<user>/ and replaces the old one', async () => {
  const noConsent = recorder(() => json([row({ consent: null })]));
  await assert.rejects(
    () =>
      account(noConsent.fetcher).uploadBodyPhoto({
        uri: 'file:///b.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 10,
      }),
    { code: 'CONSENT_REQUIRED' },
  );
  assert.equal(noConsent.calls.length, 1, 'nothing is uploaded without consent');

  const old = user + '/body-old.jpg';
  const { calls, fetcher } = recorder((url, init) => {
    if (url === 'file:///b.jpg')
      return new Response(
        new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }),
      );
    if (url.includes('/storage/')) return json({ Key: 'ok' });
    if (init.method === 'PATCH')
      return json([row({ body_photo_path: JSON.parse(init.body).body_photo_path })]);
    return json([row({ body_photo_path: old })]);
  });
  const profile = await account(fetcher).uploadBodyPhoto({
    uri: 'file:///b.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 10,
  });
  assert.equal(profile.bodyPhotoPath, user + '/body-2026-12-10T100000000Z.jpg');
  const upload = calls.find((c) => c.method === 'POST' && c.url.includes('/storage/'));
  assert.equal(
    upload.url,
    base + '/storage/v1/object/body-photos/demo-user-001/body-2026-12-10T100000000Z.jpg',
  );
  assert.equal(upload.headers['x-upsert'], 'false');
  assert.ok(
    calls.some(
      (c) => c.method === 'DELETE' && c.url.endsWith('/body-photos/demo-user-001/body-old.jpg'),
    ),
  );
});

test('uploadBodyPhoto rolls back the stored file if the profile update fails', async () => {
  const { calls, fetcher } = recorder((url, init) => {
    if (url.startsWith('file:'))
      return new Response(
        new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' }),
      );
    if (url.includes('/storage/')) return json({});
    if (init.method === 'PATCH') return json({ message: 'down' }, 503);
    return json([row()]);
  });
  await assert.rejects(
    () =>
      account(fetcher).uploadBodyPhoto({
        uri: 'file:///b.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 10,
      }),
    { code: 'UNAVAILABLE', retryable: true },
  );
  assert.ok(
    calls.some((c) => c.method === 'DELETE' && c.url.includes('/body-photos/demo-user-001/body-')),
  );
});

test('deleteAccount calls the server function with the user token', async () => {
  const { calls, fetcher } = recorder(() => json({ ok: true }));
  await account(fetcher).deleteAccount();
  assert.equal(calls[0].url, base + '/functions/v1/delete-account');
  assert.equal(calls[0].headers.Authorization, 'Bearer jwt');
});

test('network errors are retryable and hide raw messages; HTTP is refused', async () => {
  const port = account(async () => {
    throw new Error('socket hang up');
  });
  await assert.rejects(
    () => port.getProfile(),
    (error) => {
      assert.equal(error.code, 'NETWORK');
      assert.equal(error.retryable, true);
      assert.doesNotMatch(error.message, /socket/);
      return true;
    },
  );
  assert.throws(() => account(fetch, { url: 'http://example.com' }), {
    code: 'CONFIGURATION',
  });
});

/** A server that never answers: only the client timeout can end the request. */
const hanging = (_url, init) =>
  new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(init.signal.reason));
  });

const tryonAdapter = (fetcher, keys = ['key-1', 'key-2'], extra = {}) =>
  createSupabaseTryon({
    url: base,
    publishableKey: 'pk',
    fetcher,
    session: async () => session,
    newKey: () => keys.shift(),
    ...extra,
  });

test('slow network: a request that never answers times out as a retryable NETWORK error', async () => {
  const slowError = (error) => {
    assert.equal(error.code, 'NETWORK');
    assert.equal(error.retryable, true);
    assert.match(error.message, /tardando demasiado/);
    return true;
  };
  await assert.rejects(() => account(hanging, { timeoutMs: 20 }).getProfile(), slowError);
  await assert.rejects(
    () => tryonAdapter(hanging, undefined, { timeoutMs: 20 }).getTryon('t-1'),
    slowError,
  );
});

test('createTryon sends only the request plus an Idempotency-Key and maps rows', async () => {
  const { calls, fetcher } = recorder(() =>
    json({
      tryons: [
        { id: 't-1', user_id: user, garment_id: 'g-1', outfit_id: 'o-1', status: 'pending' },
      ],
    }),
  );
  const [tryon] = await tryonAdapter(fetcher).createTryon({ outfitId: 'o-1', garmentIds: ['g-1'] });
  assert.deepEqual(tryon, {
    id: 't-1',
    userId: user,
    garmentId: 'g-1',
    outfitId: 'o-1',
    status: 'pending',
  });
  assert.equal(calls[0].url, base + '/functions/v1/tryon');
  assert.deepEqual(JSON.parse(calls[0].body), { garmentIds: ['g-1'], outfitId: 'o-1' });
  assert.equal(calls[0].headers['Idempotency-Key'], 'key-1');
});

test('a retried try-on reuses its key; a new action after success gets a new one', async () => {
  const { calls, fetcher } = recorder((url, init, n) =>
    n === 1
      ? json({ message: 'down' }, 503)
      : json([{ id: 't', user_id: user, garment_id: 'g-1', status: 'pending' }]),
  );
  const port = tryonAdapter(fetcher);
  await assert.rejects(() => port.createTryon({ garmentIds: ['g-1'] }), { retryable: true });
  await port.createTryon({ garmentIds: ['g-1'] });
  await port.createTryon({ garmentIds: ['g-1'] });
  assert.deepEqual(
    calls.map((c) => c.headers['Idempotency-Key']),
    ['key-1', 'key-1', 'key-2'],
  );
});

test('server domain errors (consent, quota) pass through with their code', async () => {
  const consentErr = recorder(() =>
    json({ code: 'CONSENT_REQUIRED', message: 'Falta el consentimiento.' }, 403),
  );
  await assert.rejects(() => tryonAdapter(consentErr.fetcher).createTryon({ garmentIds: ['g'] }), {
    code: 'CONSENT_REQUIRED',
    message: 'Falta el consentimiento.',
  });
  const plain403 = recorder(() => json({ message: 'rls' }, 403));
  await assert.rejects(() => tryonAdapter(plain403.fetcher).getTryon('t'), { code: 'FORBIDDEN' });
  const notTryonable = recorder(() => json({ code: 'GARMENT_NOT_TRYONABLE', message: 'No.' }, 422));
  await assert.rejects(
    () => tryonAdapter(notTryonable.fetcher).createTryon({ garmentIds: ['g'] }),
    {
      code: 'GARMENT_NOT_TRYONABLE',
    },
  );
  const quota = recorder(() => json({ code: 'QUOTA_EXCEEDED' }, 429));
  await assert.rejects(() => tryonAdapter(quota.fetcher).createTryon({ garmentIds: ['g'] }), {
    code: 'QUOTA_EXCEEDED',
    retryable: false,
  });
});

test('getTryon polls the Edge Function and rejects foreign images', async () => {
  const { calls, fetcher } = recorder(() =>
    json({
      ok: true,
      tryon: {
        id: 't',
        user_id: user,
        garment_id: 'g',
        status: 'ready',
        image_path: user + '/tryon-t.png',
      },
    }),
  );
  const tryon = await tryonAdapter(fetcher).getTryon('t');
  assert.deepEqual(tryon.asset, { bucket: 'tryon-images', path: user + '/tryon-t.png' });
  assert.equal(calls[0].url, base + '/functions/v1/tryon?id=t');
  assert.equal(calls[0].method, 'GET');

  const preview = recorder(() =>
    json({
      ok: true,
      tryon: {
        id: 't',
        user_id: user,
        garment_id: 'g',
        status: 'ready',
        image_path: null,
        preview_url: 'https://cdn.clothsy.example/r.png',
        expires_at: '2026-12-15T10:00:00Z',
      },
    }),
  );
  const notSaved = await tryonAdapter(preview.fetcher).getTryon('t');
  assert.equal(notSaved.previewUrl, 'https://cdn.clothsy.example/r.png');
  assert.equal(notSaved.expiresAt, '2026-12-15T10:00:00Z');

  const foreign = recorder(() =>
    json({
      ok: true,
      tryon: {
        id: 't',
        user_id: user,
        garment_id: 'g',
        status: 'ready',
        image_path: 'other/tryon.png',
      },
    }),
  );
  await assert.rejects(() => tryonAdapter(foreign.fetcher).getTryon('t'), {
    code: 'FORBIDDEN_ASSET',
  });
  const missing = recorder(() =>
    json({ ok: false, error: { code: 'NOT_FOUND', message: 'No está.', retryable: false } }, 404),
  );
  await assert.rejects(() => tryonAdapter(missing.fetcher).getTryon('t'), { code: 'NOT_FOUND' });
});

test('Edge Function envelopes {ok:false, error} keep their code and message', async () => {
  const quota = recorder(() =>
    json(
      { ok: false, error: { code: 'QUOTA_EXCEEDED', message: 'Límite.', retryable: false } },
      429,
    ),
  );
  await assert.rejects(() => tryonAdapter(quota.fetcher).createTryon({ garmentIds: ['g'] }), {
    code: 'QUOTA_EXCEEDED',
    message: 'Límite.',
  });
  const photo = recorder(() =>
    json(
      {
        ok: false,
        error: { code: 'BODY_PHOTO_REQUIRED', message: 'Sube tu foto.', retryable: false },
      },
      409,
    ),
  );
  await assert.rejects(() => tryonAdapter(photo.fetcher).createTryon({ garmentIds: ['g'] }), {
    code: 'BODY_PHOTO_REQUIRED',
  });
});

test('the runtimes swap mock and real adapters behind the same ports', () => {
  const live = {
    EXPO_PUBLIC_ACCOUNT_MODE: 'live',
    EXPO_PUBLIC_TRYON_MODE: 'live',
    EXPO_PUBLIC_SUPABASE_URL: base,
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pk',
  };
  const getSession = async () => session;
  const fixtureProfile = createProfileRuntime({}, getSession);
  const liveProfile = createProfileRuntime(live, getSession);
  assert.deepEqual([fixtureProfile.mode, liveProfile.mode], ['fixture', 'live']);
  assert.deepEqual(
    Object.keys(fixtureProfile.profile)
      .filter((k) => k !== 'inspect')
      .sort(),
    Object.keys(liveProfile.profile).sort(),
  );
  const fixtureTryon = createTryonRuntime({}, fixtureProfile.profile, getSession);
  const liveTryon = createTryonRuntime(live, liveProfile.profile, getSession);
  assert.deepEqual([fixtureTryon.mode, liveTryon.mode], ['fixture', 'live']);
  assert.deepEqual(
    Object.keys(fixtureTryon.tryon)
      .filter((k) => k !== 'creditsLeft')
      .sort(),
    Object.keys(liveTryon.tryon).sort(),
  );
});
