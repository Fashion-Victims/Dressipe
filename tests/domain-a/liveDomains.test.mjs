import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseAccount, SESSION_KEY } from '../../src/features/account/api.ts';
import {
  createMemorySessionStore,
  observeSessionStore,
} from '../../src/features/account/sessionStoreCore.ts';
import { createLiveDomains, storedDomainSession } from '../../src/integration/liveDomains.ts';
import { saveLookRoute } from '../../src/features/tryon/saveLook.ts';

const json = (data) => new Response(JSON.stringify(data), { status: 200 });
const session = (userId = 'user-a', accessToken = 'token-1') => ({
  userId,
  accessToken,
  email: 'test@dressipe.test',
  isDemo: false,
});
const config = { url: 'https://test.supabase.co', publishableKey: 'public' };

test('A session connects B and D; a live try-on saves through the real D adapter', async () => {
  let current = session();
  const calls = [];
  const bridge = createLiveDomains({
    ...config,
    session: current,
    account: { getSession: async () => current },
    fetcher: async (url, init) => {
      calls.push({
        url: String(url),
        token: new Headers(init.headers).get('authorization'),
        body: init.body && JSON.parse(init.body),
      });
      if (String(url).includes('/garments?'))
        return json([
          {
            id: 'g-1',
            user_id: current.userId,
            image_path: 'user-a/garment.png',
            category: 'top',
            colors: [],
            seasons: [],
            style_tags: [],
            tryonable: true,
            status: 'ready',
          },
        ]);
      return json({ ok: true, data: { id: 'look-1', userId: current.userId } });
    },
  });
  assert.equal((await bridge.runtime.wardrobe.listGarments())[0].userId, 'user-a');
  current = session('user-a', 'refreshed-token');
  const route = saveLookRoute(
    [
      {
        id: 't-1',
        userId: 'user-a',
        garmentId: 'g-1',
        status: 'ready',
        imagePath: 'user-a/tryon.png',
      },
    ],
    'outfit-1',
  );
  const request = {
    ...JSON.parse(route.params.request),
    name: 'Mi prueba',
    idempotencyKey: 'request-1',
  };
  assert.equal((await bridge.runtime.domain.saveLook(request)).id, 'look-1');
  assert.equal(calls[1].token, 'Bearer refreshed-token');
  assert.equal(calls[1].body.input.assets[0].bucket, 'tryon-images');
  assert.throws(
    () =>
      bridge.runtime.domain.saveLook({
        ...request,
        assets: [{ bucket: 'tryon-images', path: 'user-b/private.png' }],
      }),
    { code: 'FORBIDDEN_ASSET' },
  );
  current = null;
  await assert.rejects(bridge.runtime.wardrobe.listGarments());
  current = session('user-b');
  await assert.rejects(bridge.runtime.domain.listLooks());
  assert.equal(calls.length, 2, 'logout and another identity never send the stale request');
});

test('D draft crosses C public contract without spoofable identity or wear count', async () => {
  const current = session();
  const bridge = createLiveDomains({
    ...config,
    session: current,
    account: { getSession: async () => current },
    fetcher: async (url, init) => {
      assert.ok(String(url).endsWith('/rpc/c_save_outfit'));
      const body = JSON.parse(init.body);
      assert.deepEqual(Object.keys(body).sort(), [
        'p_explanation',
        'p_garment_ids',
        'p_id',
        'p_occasion',
      ]);
      return json({
        id: body.p_id,
        userId: current.userId,
        garmentIds: body.p_garment_ids,
        occasion: body.p_occasion,
        explanation: body.p_explanation,
        wornCount: 0,
      });
    },
  });
  assert.equal(
    (
      await bridge.runtime.outfits.saveOutfit({
        userId: 'user-a',
        garmentIds: ['g-1'],
        occasion: 'Casual',
        explanation: 'Own wardrobe',
        wornCount: 99,
      })
    ).wornCount,
    0,
  );
  await assert.rejects(bridge.runtime.outfits.saveOutfit({ userId: 'user-b' }), {
    code: 'FORBIDDEN',
  });
});

test('session store publishes auth-link/sign-in writes and logout before returning', async () => {
  const store = observeSessionStore(createMemorySessionStore());
  const received = [];
  const unsubscribe = store.subscribe((key, raw) => {
    if (key === SESSION_KEY) received.push(storedDomainSession(raw));
  });
  await store.setItem(
    SESSION_KEY,
    JSON.stringify({ ...session(), refreshToken: 'private-refresh' }),
  );
  assert.equal(received[0].userId, 'user-a');
  assert.equal(received[0].refreshToken, undefined);
  await store.removeItem(SESSION_KEY);
  assert.equal(received[1], null);
  unsubscribe();
  await store.setItem(SESSION_KEY, 'malformed');
  assert.equal(received.length, 2);
  assert.equal(storedDomainSession('malformed'), null);
});

test('parallel domains share one token refresh and logout prevents late restoration', async () => {
  const store = createMemorySessionStore();
  const expired = { ...session(), refreshToken: 'refresh-1', expiresAt: 1 };
  await store.setItem(SESSION_KEY, JSON.stringify(expired));
  let release,
    calls = 0;
  const account = createSupabaseAccount({
    ...config,
    sessionStore: store,
    fetcher: async (url) => {
      if (!String(url).includes('refresh_token')) return json({});
      calls++;
      await new Promise((resolve) => {
        release = resolve;
      });
      return json({
        access_token: 'fresh',
        refresh_token: 'refresh-2',
        expires_in: 3600,
        user: { id: 'user-a', email: 'test@dressipe.test' },
      });
    },
  });
  const first = account.getSession(),
    second = account.getSession();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1);
  release();
  assert.equal((await first).accessToken, 'fresh');
  assert.equal((await second).accessToken, 'fresh');
  await store.setItem(SESSION_KEY, JSON.stringify(expired));
  const pending = account.getSession();
  await new Promise((resolve) => setImmediate(resolve));
  await account.signOut();
  release();
  assert.equal(await pending, null);
  assert.equal(await store.getItem(SESSION_KEY), null);
});
