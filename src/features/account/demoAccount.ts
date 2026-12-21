import {
  AccountError,
  normalizeEmail,
  validateCredentials,
  validateSignUp,
} from '../../contracts/account/index.ts';
import type { AccountPort, ProfileRef, Session } from '../../contracts/account/index.ts';

export const DEMO_EMAIL = 'demo@dressipe.app';
export const DEMO_PASSWORD = 'demo1234';

type StoredAccount = {
  session: Session;
  password: string;
  profile: ProfileRef | null;
};

/**
 * Names given at sign-up in the offline demo, by userId. Plays the role of the Supabase
 * handle_new_user() trigger: the profile mock reads it when it creates the new profile.
 */
const signUpNames = new Map<string, string>();
export function demoSignUpName(userId: string): string | undefined {
  return signUpNames.get(userId);
}

const DEMO_PROFILE: ProfileRef = {
  id: 'profile-demo',
  userId: 'demo-user-001',
  styleTags: ['casual', 'minimal'],
  city: { name: 'Madrid', latitude: 40.4168, longitude: -3.7038, countryCode: 'ES' },
  bodyPhotoPath: null,
  consent: {
    acceptedAt: '2026-12-01T10:00:00Z',
    version: '1.0',
    adultConfirmed: true,
  },
};

export function createDemoAccountStore(): AccountPort {
  let current: Session | null = null;
  const accounts = new Map<string, StoredAccount>([
    [
      DEMO_EMAIL,
      {
        password: DEMO_PASSWORD,
        profile: DEMO_PROFILE,
        session: {
          userId: DEMO_PROFILE.userId,
          email: DEMO_EMAIL,
          accessToken: 'demo-session-token',
          isDemo: true,
        },
      },
    ],
  ]);
  let counter = 0;

  function accountFor(session: Session): StoredAccount {
    const account = accounts.get(normalizeEmail(session.email));
    if (!account) {
      throw new AccountError('AUTH_REQUIRED', 'Vuelve a iniciar sesión.');
    }
    return account;
  }

  return {
    async signIn(credentials) {
      const valid = validateCredentials(credentials);
      const account = accounts.get(valid.email);
      if (!account || account.password !== valid.password) {
        throw new AccountError('INVALID_CREDENTIALS', 'Email o contraseña incorrectos.');
      }
      current = { ...account.session };
      return current;
    },
    async signUp(credentials) {
      const valid = validateSignUp(credentials);
      if (accounts.has(valid.email)) {
        throw new AccountError('EMAIL_IN_USE', 'Ese email ya tiene una cuenta.');
      }
      counter += 1;
      const account: StoredAccount = {
        password: valid.password,
        profile: null,
        session: {
          userId: 'user-' + counter,
          email: valid.email,
          accessToken: 'session-' + counter,
          isDemo: false,
        },
      };
      accounts.set(valid.email, account);
      signUpNames.set(account.session.userId, valid.displayName);
      current = { ...account.session };
      return { status: 'session', session: current };
    },
    async signInDemo() {
      const demo = accounts.get(DEMO_EMAIL);
      if (!demo) throw new AccountError('UNAVAILABLE', 'La cuenta demo no está disponible.', true);
      current = { ...demo.session, isDemo: true };
      return current;
    },
    async signOut() {
      current = null;
    },
    async getSession() {
      return current ? { ...current } : null;
    },
    async getProfile() {
      if (!current) return null;
      return accountFor(current).profile;
    },
  };
}
