import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AccountError,
  normalizeEmail,
  validateCredentials,
} from '../../src/contracts/account/index.ts';
import {
  DEMO_EMAIL,
  DEMO_PASSWORD,
  createDemoAccountStore,
} from '../../src/features/account/demoAccount.ts';
import {
  authReducer,
  destinationFor,
  isOnboarded,
  initialAuthState,
  toAuthFailure,
} from '../../src/features/account/authMachine.ts';

test('credentials are normalised and validated', () => {
  assert.deepEqual(validateCredentials({ email: '  Demo@Dressipe.App ', password: 'demo1234' }), {
    email: 'demo@dressipe.app',
    password: 'demo1234',
  });
  assert.equal(normalizeEmail(' A@B.CO '), 'a@b.co');
  assert.throws(
    () => validateCredentials({ email: 'no-email', password: 'demo1234' }),
    (error) => {
      assert.equal(error.code, 'INVALID_EMAIL');
      return true;
    },
  );
  assert.throws(
    () => validateCredentials({ email: 'a@b.co', password: 'short' }),
    (error) => {
      assert.equal(error.code, 'WEAK_PASSWORD');
      return true;
    },
  );
});

test('the demo account logs in with its profile and can log out', async () => {
  const account = createDemoAccountStore();
  const session = await account.signIn({ email: DEMO_EMAIL, password: DEMO_PASSWORD });
  assert.equal(session.isDemo, true);
  assert.equal(session.userId, 'demo-user-001');
  assert.equal((await account.getSession())?.email, DEMO_EMAIL);

  const profile = await account.getProfile();
  assert.equal(profile?.userId, 'demo-user-001');
  assert.deepEqual(profile?.styleTags, ['casual', 'minimal']);
  assert.equal(profile?.consent?.adultConfirmed, true);

  await account.signOut();
  assert.equal(await account.getSession(), null);
  assert.equal(await account.getProfile(), null);
});

test('wrong passwords and duplicate registrations fail visibly', async () => {
  const account = createDemoAccountStore();
  await assert.rejects(
    () => account.signIn({ email: DEMO_EMAIL, password: 'wrong-pass' }),
    (error) => {
      assert.ok(error instanceof AccountError);
      assert.equal(error.code, 'INVALID_CREDENTIALS');
      return true;
    },
  );
  await assert.rejects(
    () => account.signUp({ email: DEMO_EMAIL, password: 'another123', displayName: 'Otra' }),
    (error) => {
      assert.equal(error.code, 'EMAIL_IN_USE');
      return true;
    },
  );
});

test('a new account has no profile and can sign in again later', async () => {
  const account = createDemoAccountStore();
  await assert.rejects(
    () => account.signUp({ email: 'new@dressipe.app', password: 'newpass123', displayName: '  ' }),
    (error) => {
      assert.equal(error.code, 'INVALID_NAME');
      return true;
    },
  );
  const outcome = await account.signUp({
    email: '  New@Dressipe.App ',
    password: 'newpass123',
    displayName: 'Nueva',
  });
  assert.equal(outcome.status, 'session');
  const created = outcome.session;
  assert.equal(created.isDemo, false);
  assert.equal(await account.getProfile(), null);

  await account.signOut();
  const again = await account.signIn({ email: 'new@dressipe.app', password: 'newpass123' });
  assert.equal(again.userId, created.userId);
  assert.equal(await account.getProfile(), null);
});

test('the demo shortcut always uses the isolated demo profile', async () => {
  const account = createDemoAccountStore();
  const session = await account.signInDemo();
  assert.equal(session.isDemo, true);
  assert.equal(session.email, DEMO_EMAIL);
  assert.equal((await account.getProfile())?.id, 'profile-demo');
});

test('the auth state machine exposes loading, success and recoverable errors', () => {
  const submitting = authReducer(initialAuthState, { type: 'submitting' });
  assert.equal(submitting.status, 'submitting');

  const success = authReducer(submitting, {
    type: 'success',
    result: {
      kind: 'session',
      session: {
        userId: 'user-1',
        email: 'a@b.co',
        accessToken: 'token',
        isDemo: false,
      },
      onboarded: false,
    },
  });
  assert.equal(success.status, 'success');
  assert.equal(success.result?.kind, 'session');

  const failure = authReducer(submitting, {
    type: 'error',
    error: { code: 'NETWORK', message: 'Sin conexión', retryable: true },
  });
  assert.equal(failure.status, 'error');
  assert.equal(failure.error?.retryable, true);
  assert.equal(authReducer(failure, { type: 'reset' }).status, 'idle');
});

test('failures are normalised and routing depends on having a profile', () => {
  const failure = toAuthFailure(
    new AccountError('INVALID_CREDENTIALS', 'Email o contraseña incorrectos.'),
  );
  assert.deepEqual(failure, {
    code: 'INVALID_CREDENTIALS',
    message: 'Email o contraseña incorrectos.',
    retryable: false,
  });
  assert.equal(toAuthFailure(new Error('boom')).code, 'UNAVAILABLE');
  assert.equal(toAuthFailure(new Error('boom')).retryable, true);
  assert.equal(destinationFor(true), '/today');
  assert.equal(destinationFor(false), '/onboarding/style');
});

test('an empty profile from the sign-up trigger still goes to onboarding', () => {
  const consent = { acceptedAt: '2026-12-11T10:00:00.000Z', version: '1.0', adultConfirmed: true };
  assert.equal(isOnboarded({ consent: null }, { isDemo: false }), false);
  assert.equal(isOnboarded(null, { isDemo: false }), false);
  assert.equal(
    isOnboarded({ consent: { ...consent, adultConfirmed: false } }, { isDemo: false }),
    false,
  );
  assert.equal(isOnboarded({ consent }, { isDemo: false }), true);
  assert.equal(isOnboarded({ consent: null }, { isDemo: true }), true, 'read-only demo skips it');
});
