import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RESET_PASSWORD_PATH,
  linkParamsFromUrl,
  parseAuthLink,
  safeRedirect,
} from '../../src/contracts/account/index.ts';
import { SESSION_KEY, createSupabaseAccount } from '../../src/features/account/api.ts';
import {
  CONSUMED_LINKS_KEY,
  createSupabaseAuthLinks,
} from '../../src/features/account/authLinksApi.ts';
import { createDemoAuthLinks } from '../../src/features/account/authLinksDemo.ts';
import {
  checkNewPassword,
  resolveAuthCallback,
  resolveResetStage,
} from '../../src/features/account/authLinkFlow.ts';
import { createDemoAccountStore } from '../../src/features/account/demoAccount.ts';
import { createMemorySessionStore } from '../../src/features/account/sessionStoreCore.ts';

const BASE = 'https://demo-project.supabase.co';
const REDIRECTS = {
  callback: 'dressipe://auth/callback',
  resetPassword: 'https://app.dressipe.test/auth/reset-password',
};
const USER = { id: 'user-123', email: 'ana@example.com' };

function json(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function fakeFetch(...responses) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? 'GET',
      headers: init.headers ?? {},
      body: init.body ? JSON.parse(init.body) : undefined,
    });
    const next = responses.shift();
    if (!next) throw new Error('unexpected request ' + url);
    if (next === 'network') throw new TypeError('fetch failed');
    return next;
  };
  return { fetcher, calls };
}

function links(fetcher, store = createMemorySessionStore(), now = () => 1_000_000) {
  return createSupabaseAuthLinks({
    url: BASE,
    publishableKey: 'sb_publishable_test',
    sessionStore: store,
    redirectTo: REDIRECTS,
    fetcher,
    now,
  });
}

async function rejectsWith(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code);
    return true;
  });
}

// ---------- contract ----------

test('safeRedirect only accepts exact internal routes from the allowlist', () => {
  assert.equal(safeRedirect('/today'), '/today');
  assert.equal(safeRedirect('/onboarding/style'), '/onboarding/style');
  for (const bad of [
    'https://evil.example/today',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    '/today?next=https://evil.example',
    '/garments/new',
    '',
    undefined,
    ['/today'],
  ]) {
    assert.equal(safeRedirect(bad), null, String(bad));
  }
});

test('link params are read from web, deep link and Expo URLs; the fragment wins', () => {
  assert.deepEqual(
    linkParamsFromUrl(
      'https://app.test/auth/callback?type=signup#access_token=a%2Bb&type=recovery',
    ),
    { type: 'recovery', access_token: 'a+b' },
  );
  assert.deepEqual(linkParamsFromUrl('dressipe://auth/callback?token_hash=h1&type=signup'), {
    token_hash: 'h1',
    type: 'signup',
  });
  assert.deepEqual(
    linkParamsFromUrl(
      'exp://192.168.1.2:8081/--/auth/reset-password#error_description=Link+expired',
    ),
    { error_description: 'Link expired' },
  );
  assert.deepEqual(linkParamsFromUrl('https://app.test/x?bad=%E0%A4%A'), { bad: '' });
  assert.deepEqual(linkParamsFromUrl(null), {});
});

test('parseAuthLink types tokens, token hashes and Supabase errors', () => {
  assert.deepEqual(
    parseAuthLink({
      access_token: 'at',
      refresh_token: 'rt',
      expires_in: '3600',
      type: 'signup',
      next: '/profile',
    }),
    {
      kind: 'tokens',
      type: 'signup',
      accessToken: 'at',
      refreshToken: 'rt',
      expiresIn: 3600,
      next: '/profile',
    },
  );
  assert.deepEqual(
    parseAuthLink({ token_hash: 'h', type: 'recovery', next: 'https://evil.example' }),
    {
      kind: 'token_hash',
      type: 'recovery',
      tokenHash: 'h',
      next: null,
    },
  );
  assert.deepEqual(parseAuthLink({ token_hash: ['h'], type: ['signup'] }).kind, 'token_hash');
  assert.deepEqual(
    parseAuthLink({ error: 'access_denied', error_code: 'otp_expired', error_description: 'x' }),
    { kind: 'error', code: 'LINK_EXPIRED' },
  );
  assert.deepEqual(parseAuthLink({ error: 'access_denied' }), {
    kind: 'error',
    code: 'LINK_INVALID',
  });
  assert.deepEqual(parseAuthLink({ error: 'x', error_description: 'Token already used' }), {
    kind: 'error',
    code: 'LINK_USED',
  });
  assert.deepEqual(parseAuthLink({ access_token: 'at', type: 'signup' }), {
    kind: 'error',
    code: 'LINK_INVALID',
  });
  assert.deepEqual(parseAuthLink({ token_hash: 'h', type: 'admin' }), {
    kind: 'error',
    code: 'LINK_INVALID',
  });
  assert.deepEqual(parseAuthLink({ code: 'pkce-code' }), { kind: 'error', code: 'LINK_INVALID' });
  assert.deepEqual(parseAuthLink({ next: '/today' }), { kind: 'none' });
});

// ---------- Supabase adapter ----------

test('password reset e-mail uses the reset redirect and never reveals unknown accounts', async () => {
  const { fetcher, calls } = fakeFetch(json(200, {}), json(400, { error_code: 'user_not_found' }));
  const port = links(fetcher);
  await port.requestPasswordReset('  Ana@Example.com ');
  await port.requestPasswordReset('nobody@example.com');
  assert.equal(
    calls[0].url,
    BASE + '/auth/v1/recover?redirect_to=' + encodeURIComponent(REDIRECTS.resetPassword),
  );
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body, { email: 'ana@example.com' });
  assert.equal(calls[0].headers.apikey, 'sb_publishable_test');
  assert.equal(calls.length, 2);
});

test('reset and resend map invalid email, rate limit, outage and network errors', async () => {
  const { fetcher, calls } = fakeFetch(json(429, {}), json(503, {}), 'network', json(200, {}));
  const port = links(fetcher);
  await rejectsWith(port.requestPasswordReset('no-email'), 'INVALID_EMAIL');
  assert.equal(calls.length, 0);
  await rejectsWith(port.requestPasswordReset('ana@example.com'), 'RATE_LIMITED');
  await rejectsWith(port.resendConfirmation('ana@example.com'), 'UNAVAILABLE');
  await rejectsWith(port.resendConfirmation('ana@example.com'), 'NETWORK');
  await port.resendConfirmation('ana@example.com');
  assert.equal(
    calls[3].url,
    BASE + '/auth/v1/resend?redirect_to=' + encodeURIComponent(REDIRECTS.callback),
  );
  assert.deepEqual(calls[3].body, { type: 'signup', email: 'ana@example.com' });
});

test('a token-hash link is verified once, persisted for the account adapter and then refused', async () => {
  const store = createMemorySessionStore();
  const { fetcher, calls } = fakeFetch(
    json(200, { access_token: 'at-1', refresh_token: 'rt-1', expires_in: 3600, user: USER }),
  );
  const port = links(fetcher, store);
  const link = parseAuthLink({ token_hash: 'secret-hash', type: 'signup' });

  const completed = await port.completeAuthLink(link);
  assert.equal(completed.type, 'signup');
  assert.equal(completed.session.userId, USER.id);
  assert.deepEqual(calls[0].body, { type: 'signup', token_hash: 'secret-hash' });
  assert.equal(port.hasRecoverySession(), false);

  // Elena's account adapter reads the same stored session.
  const account = createSupabaseAccount({
    url: BASE,
    publishableKey: 'sb_publishable_test',
    sessionStore: store,
    fetcher: async () => assert.fail('no network expected'),
    now: () => 1_000_000,
  });
  const session = await account.getSession();
  assert.equal(session.userId, USER.id);
  assert.equal(session.email, USER.email);
  assert.equal(session.isDemo, false);

  await rejectsWith(port.completeAuthLink(link), 'LINK_USED');
  assert.equal(calls.length, 1);
  assert.equal((await store.getItem(CONSUMED_LINKS_KEY)).includes('secret-hash'), false);
});

test('verify errors map to expired, invalid and retryable outage', async () => {
  const { fetcher } = fakeFetch(
    json(403, { error_code: 'otp_expired', msg: 'Email link is invalid or has expired' }),
    json(400, { error_code: 'validation_failed' }),
    json(502, {}),
  );
  const port = links(fetcher);
  await rejectsWith(
    port.completeAuthLink(parseAuthLink({ token_hash: 'a', type: 'signup' })),
    'LINK_EXPIRED',
  );
  await rejectsWith(
    port.completeAuthLink(parseAuthLink({ token_hash: 'b', type: 'signup' })),
    'LINK_INVALID',
  );
  await assert.rejects(
    port.completeAuthLink(parseAuthLink({ token_hash: 'c', type: 'signup' })),
    (error) => error.code === 'UNAVAILABLE' && error.retryable === true,
  );
  await rejectsWith(port.completeAuthLink({ kind: 'none' }), 'LINK_INVALID');
  await rejectsWith(port.completeAuthLink({ kind: 'error', code: 'LINK_EXPIRED' }), 'LINK_EXPIRED');
});

test('fragment tokens are checked against /auth/v1/user before they are stored', async () => {
  const store = createMemorySessionStore();
  const { fetcher, calls } = fakeFetch(json(200, USER), json(401, {}));
  const port = links(fetcher, store);
  const ok = parseAuthLink({
    access_token: 'at-2',
    refresh_token: 'rt-2',
    expires_in: '60',
    type: 'recovery',
  });
  const completed = await port.completeAuthLink(ok);
  assert.equal(calls[0].url, BASE + '/auth/v1/user');
  assert.equal(calls[0].headers.Authorization, 'Bearer at-2');
  assert.equal(completed.session.expiresAt, 1_000_000 + 60_000);
  assert.equal(port.hasRecoverySession(), true);
  assert.equal(JSON.parse(await store.getItem(SESSION_KEY)).accessToken, 'at-2');

  const stale = parseAuthLink({ access_token: 'old', refresh_token: 'r', type: 'signup' });
  await rejectsWith(port.completeAuthLink(stale), 'LINK_EXPIRED');
});

test('updatePassword needs a recovery session, then ends it', async () => {
  const store = createMemorySessionStore();
  const { fetcher, calls } = fakeFetch(
    json(200, { access_token: 'rec', refresh_token: 'r', expires_in: 3600, user: USER }),
    json(422, { error_code: 'same_password' }),
    json(200, USER),
    json(204),
  );
  const port = links(fetcher, store);
  await rejectsWith(port.updatePassword('newpass123'), 'AUTH_REQUIRED');
  assert.equal(calls.length, 0);

  await port.completeAuthLink(parseAuthLink({ token_hash: 'rh', type: 'recovery' }));
  await rejectsWith(port.updatePassword('short'), 'WEAK_PASSWORD');
  await rejectsWith(port.updatePassword('oldpass123'), 'SAME_PASSWORD');
  assert.equal(port.hasRecoverySession(), true);

  await port.updatePassword('newpass123');
  assert.equal(calls[2].url, BASE + '/auth/v1/user');
  assert.equal(calls[2].method, 'PUT');
  assert.equal(calls[2].headers.Authorization, 'Bearer rec');
  assert.deepEqual(calls[2].body, { password: 'newpass123' });
  assert.equal(calls[3].url, BASE + '/auth/v1/logout');
  assert.equal(port.hasRecoverySession(), false);
  assert.equal(await store.getItem(SESSION_KEY), null);
});

test('an expired recovery session asks for a new link', async () => {
  const { fetcher } = fakeFetch(
    json(200, { access_token: 'rec', user: USER }),
    json(401, { error_code: 'bad_jwt' }),
  );
  const port = links(fetcher);
  await port.completeAuthLink(parseAuthLink({ token_hash: 'rh2', type: 'recovery' }));
  await rejectsWith(port.updatePassword('newpass123'), 'LINK_EXPIRED');
  assert.equal(port.hasRecoverySession(), false);
});

test('the adapter refuses plain HTTP and a missing key', () => {
  const base = {
    publishableKey: 'k',
    sessionStore: createMemorySessionStore(),
    redirectTo: REDIRECTS,
  };
  assert.throws(() => createSupabaseAuthLinks({ ...base, url: 'http://evil.example' }), /HTTPS/);
  assert.throws(
    () => createSupabaseAuthLinks({ ...base, url: BASE, publishableKey: ' ' }),
    /clave/,
  );
  assert.doesNotThrow(() => createSupabaseAuthLinks({ ...base, url: 'http://127.0.0.1:54321' }));
});

// ---------- flows with the demo adapter ----------

function deps(links) {
  return { links, account: createDemoAccountStore() };
}

function paramsOf(url) {
  return linkParamsFromUrl(url);
}

test('callback confirms an account and redirects to onboarding or an allowed next route', async () => {
  const demo = createDemoAuthLinks();
  await demo.resendConfirmation('nueva@example.com');
  assert.deepEqual(await resolveAuthCallback(paramsOf(demo.lastEmail().url), deps(demo)), {
    kind: 'redirect',
    to: '/onboarding/style',
  });

  await demo.resendConfirmation('nueva@example.com');
  const withNext = { ...paramsOf(demo.lastEmail().url), next: '/profile' };
  assert.deepEqual(await resolveAuthCallback(withNext, deps(demo)), {
    kind: 'redirect',
    to: '/profile',
  });

  await demo.resendConfirmation('nueva@example.com');
  const evil = { ...paramsOf(demo.lastEmail().url), next: 'https://evil.example' };
  assert.deepEqual(await resolveAuthCallback(evil, deps(demo)), {
    kind: 'redirect',
    to: '/onboarding/style',
  });
});

test('callback reports used, expired, invalid and missing links', async () => {
  let clock = 0;
  const demo = createDemoAuthLinks({ now: () => clock });
  await demo.resendConfirmation('ana@example.com');
  const used = paramsOf(demo.lastEmail().url);
  await resolveAuthCallback(used, deps(demo));
  const again = await resolveAuthCallback(used, deps(demo));
  assert.equal(again.kind, 'error');
  assert.equal(again.failure.code, 'LINK_USED');

  await demo.resendConfirmation('ana@example.com');
  clock = 2 * 60 * 60 * 1000;
  const expired = await resolveAuthCallback(paramsOf(demo.lastEmail().url), deps(demo));
  assert.equal(expired.failure.code, 'LINK_EXPIRED');

  const forged = await resolveAuthCallback({ token_hash: 'forged', type: 'signup' }, deps(demo));
  assert.equal(forged.failure.code, 'LINK_INVALID');

  const fromSupabase = await resolveAuthCallback(
    paramsOf('https://app.test/auth/callback#error=access_denied&error_code=otp_expired'),
    deps(demo),
  );
  assert.equal(fromSupabase.failure.code, 'LINK_EXPIRED');

  const empty = await resolveAuthCallback({}, deps(demo));
  assert.equal(empty.failure.code, 'LINK_INVALID');
});

test('a recovery link opened on /auth/callback continues on /auth/reset-password', async () => {
  const demo = createDemoAuthLinks();
  await demo.requestPasswordReset('ana@example.com');
  const recovery = paramsOf(demo.lastEmail().url);
  assert.deepEqual(await resolveAuthCallback(recovery, deps(demo)), {
    kind: 'redirect',
    to: RESET_PASSWORD_PATH,
  });
  assert.deepEqual(await resolveResetStage({}, demo), { stage: 'set-password' });
});

test('full recovery: request, open link once, set a new password, link cannot be reused', async () => {
  const demo = createDemoAuthLinks();
  assert.deepEqual(await resolveResetStage({}, demo), { stage: 'request' });

  await demo.requestPasswordReset('Ana@Example.com');
  const email = demo.lastEmail();
  assert.equal(email.email, 'ana@example.com');
  assert.ok(email.url.startsWith(RESET_PASSWORD_PATH + '?token_hash='));

  assert.deepEqual(await resolveResetStage(paramsOf(email.url), demo), { stage: 'set-password' });
  assert.deepEqual(checkNewPassword('newpass123', 'newpass124')?.code, 'PASSWORD_MISMATCH');
  assert.equal(checkNewPassword('newpass123', 'newpass123'), null);
  await demo.updatePassword('newpass123');
  assert.equal(demo.passwordChangedFor('ana@example.com'), true);
  assert.equal(demo.hasRecoverySession(), false);

  const reused = await resolveResetStage(paramsOf(email.url), demo);
  assert.equal(reused.stage, 'error');
  assert.equal(reused.failure.code, 'LINK_USED');
});

test('a confirmation link is not accepted as a recovery link', async () => {
  const demo = createDemoAuthLinks();
  await demo.resendConfirmation('ana@example.com');
  const stage = await resolveResetStage(paramsOf(demo.lastEmail().url), demo);
  assert.equal(stage.stage, 'error');
  assert.equal(stage.failure.code, 'LINK_INVALID');
});

test('app entry restores the session and picks welcome, onboarding or Today', async () => {
  const { resolveStartRoute } = await import('../../src/features/account/authLinkFlow.ts');
  const account = createDemoAccountStore();
  assert.equal(await resolveStartRoute(account), '/welcome');

  await account.signInDemo();
  assert.equal(await resolveStartRoute(account), '/today');

  await account.signOut();
  await account.signUp({ email: 'nueva@example.com', password: 'nueva1234', displayName: 'Nueva' });
  assert.equal(await resolveStartRoute(account), '/onboarding/style');

  const broken = {
    getSession: async () => {
      throw new Error('storage unavailable');
    },
  };
  assert.equal(await resolveStartRoute(broken), '/welcome');
});
