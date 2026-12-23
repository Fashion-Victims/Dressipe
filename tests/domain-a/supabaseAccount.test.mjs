import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseAccount } from '../../src/features/account/api.ts';
import { createMemorySessionStore } from '../../src/features/account/sessionStoreCore.ts';

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const tokenBody = (access = 'access-1', refresh = 'refresh-1', expires = 3600) => ({
  access_token: access,
  refresh_token: refresh,
  expires_in: expires,
  user: { id: 'user-1', email: 'demo@dressipe.app' },
});
const base = (fetcher, extra = {}) => ({
  url: 'https://project.supabase.co',
  publishableKey: 'public-key',
  sessionStore: createMemorySessionStore(),
  fetcher,
  ...extra,
});
const stored = async (store) => {
  const raw = await store.getItem('dressipe:account:session');
  return raw ? JSON.parse(raw) : null;
};

test('signIn stores a session that survives adapter recreation without network', async () => {
  const store = createMemorySessionStore();
  let now = 1_000_000;
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, init });
    return json(tokenBody());
  };
  const account = createSupabaseAccount(base(fetcher, { sessionStore: store, now: () => now }));
  const session = await account.signIn({ email: ' Demo@Dressipe.App ', password: 'demo1234' });
  assert.equal(session.userId, 'user-1');
  assert.equal(session.accessToken, 'access-1');
  assert.equal(calls[0].url, 'https://project.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(calls[0].init.headers.apikey, 'public-key');
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    email: 'demo@dressipe.app',
    password: 'demo1234',
  });
  assert.equal((await stored(store)).accessToken, 'access-1');

  const offline = createSupabaseAccount({
    ...base(
      async () => {
        throw new Error('should not call network');
      },
      { sessionStore: store, now: () => now },
    ),
  });
  const restored = await offline.getSession();
  assert.equal(restored?.accessToken, 'access-1');
});

test('expired sessions refresh automatically and persist the new tokens', async () => {
  const store = createMemorySessionStore();
  let now = 1_000_000;
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push(url);
    if (url.includes('grant_type=refresh_token')) {
      assert.deepEqual(JSON.parse(init.body), { refresh_token: 'refresh-1' });
      return json(tokenBody('access-2', 'refresh-2', 3600));
    }
    return json(tokenBody('access-1', 'refresh-1', 10));
  };
  const account = createSupabaseAccount({ ...base(fetcher), sessionStore: store, now: () => now });
  await account.signIn({ email: 'demo@dressipe.app', password: 'demo1234' });
  now += 20_000;
  const refreshed = await account.getSession();
  assert.equal(refreshed?.accessToken, 'access-2');
  assert.equal((await stored(store)).refreshToken, 'refresh-2');
  assert.equal(calls.filter((url) => url.includes('grant_type=refresh_token')).length, 1);
});

test('a rejected refresh clears the session instead of looping', async () => {
  const store = createMemorySessionStore();
  let now = 1_000_000;
  const fetcher = async (url) =>
    url.includes('grant_type=refresh_token')
      ? json({ msg: 'invalid' }, 400)
      : json(tokenBody('access-1', 'refresh-1', 10));
  const account = createSupabaseAccount({ ...base(fetcher), sessionStore: store, now: () => now });
  await account.signIn({ email: 'demo@dressipe.app', password: 'demo1234' });
  now += 20_000;
  assert.equal(await account.getSession(), null);
  assert.equal(await stored(store), null);
});

test('signUp supports both confirmation-required and auto-confirmed projects', async () => {
  let sentBody;
  const confirmAccount = createSupabaseAccount(
    base(async (_url, init) => {
      sentBody = JSON.parse(init.body);
      return json({ user: { id: 'user-2', email: 'new@dressipe.app' } });
    }),
  );
  const confirm = await confirmAccount.signUp({
    email: 'new@dressipe.app',
    password: 'newpass123',
    displayName: '  Ana   María ',
  });
  assert.deepEqual(confirm, { status: 'confirmation_required', email: 'new@dressipe.app' });
  // The name travels as user metadata; the DB trigger copies it into profiles.display_name.
  assert.deepEqual(sentBody.data, { display_name: 'Ana María' });

  const autoAccount = createSupabaseAccount(base(async () => json(tokenBody('auto-access'))));
  const auto = await autoAccount.signUp({
    email: 'new@dressipe.app',
    password: 'newpass123',
    displayName: 'Ana',
  });
  assert.equal(auto.status, 'session');
  if (auto.status === 'session') assert.equal(auto.session.accessToken, 'auto-access');
});

test('invalid credentials and duplicate emails map to clear errors', async () => {
  const invalid = createSupabaseAccount(base(async () => json({ error: 'invalid_grant' }, 400)));
  await assert.rejects(
    () => invalid.signIn({ email: 'demo@dressipe.app', password: 'wrong1234' }),
    (error) => {
      assert.equal(error.code, 'INVALID_CREDENTIALS');
      return true;
    },
  );

  const duplicate = createSupabaseAccount(
    base(async () => json({ msg: 'User already registered' }, 422)),
  );
  await assert.rejects(
    () =>
      duplicate.signUp({ email: 'demo@dressipe.app', password: 'another1234', displayName: 'Ana' }),
    (error) => {
      assert.equal(error.code, 'EMAIL_IN_USE');
      return true;
    },
  );
});

test('profiles are mapped from Supabase rows and empty profiles are null', async () => {
  const fetcher = async (url) => {
    if (url.includes('/rest/v1/profiles')) {
      return json([
        {
          id: 'user-1',
          user_id: 'user-1',
          style_tags: ['casual'],
          city: { name: 'Madrid', latitude: 40.4, longitude: -3.7, countryCode: 'ES' },
          body_photo_path: null,
          consent: { acceptedAt: '2026-12-01T10:00:00Z', version: '1.0', adultConfirmed: true },
        },
      ]);
    }
    return json(tokenBody());
  };
  const account = createSupabaseAccount(base(fetcher));
  await account.signIn({ email: 'demo@dressipe.app', password: 'demo1234' });
  const profile = await account.getProfile();
  assert.equal(profile?.userId, 'user-1');
  assert.deepEqual(profile?.styleTags, ['casual']);
  assert.equal(profile?.city?.name, 'Madrid');
  assert.equal(profile?.consent?.adultConfirmed, true);

  const empty = createSupabaseAccount(
    base(async (url) => (url.includes('/rest/v1/profiles') ? json([]) : json(tokenBody()))),
  );
  await empty.signIn({ email: 'demo@dressipe.app', password: 'demo1234' });
  assert.equal(await empty.getProfile(), null);
});

test('signOut clears local state even if the logout request fails', async () => {
  const store = createMemorySessionStore();
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, headers: init.headers });
    if (url.endsWith('/auth/v1/logout')) return json({}, 500);
    return json(tokenBody());
  };
  const account = createSupabaseAccount(base(fetcher, { sessionStore: store }));
  await account.signIn({ email: 'demo@dressipe.app', password: 'demo1234' });
  await account.signOut();
  assert.equal(await account.getSession(), null);
  assert.equal(await stored(store), null);
  const logout = calls.find((call) => call.url.endsWith('/auth/v1/logout'));
  assert.equal(logout?.headers.Authorization, 'Bearer access-1');
});

test('network failure is retryable and configuration is validated', async () => {
  const account = createSupabaseAccount(
    base(async () => {
      throw new Error('offline');
    }),
  );
  await assert.rejects(
    () => account.signIn({ email: 'demo@dressipe.app', password: 'demo1234' }),
    (error) => {
      assert.equal(error.code, 'NETWORK');
      assert.equal(error.retryable, true);
      return true;
    },
  );

  assert.throws(() =>
    createSupabaseAccount({
      url: 'http://example.com',
      publishableKey: 'public',
      sessionStore: createMemorySessionStore(),
    }),
  );
  assert.throws(() =>
    createSupabaseAccount({
      url: 'https://project.supabase.co',
      publishableKey: '',
      sessionStore: createMemorySessionStore(),
    }),
  );
});

test('the demo shortcut uses the isolated demo credentials', async () => {
  let body;
  const account = createSupabaseAccount(
    base(async (url, init) => {
      if (url.includes('grant_type=password')) body = JSON.parse(init.body);
      return json(tokenBody());
    }),
  );
  const session = await account.signInDemo();
  assert.equal(session.isDemo, true);
  assert.deepEqual(body, { email: 'demo@dressipe.local', password: 'dressipe-demo' });
});
