/**
 * In-memory fixture implementation of AccountPort. No network, no credentials.
 * Applies the same contract rules as the real adapter so screens behave the same.
 */
import {
  DomainError,
  bodyPhotoPathFor,
  hasValidConsent,
  parseBodyPhotoUpload,
  parseCredentials,
  parseProfile,
  parseProfileUpdate,
} from '../../contracts/account/index.ts';
import type { ProfileRef, Session } from '../../contracts/account/index.ts';
import type { AccountPort, SessionListener } from '../../contracts/account/ports.ts';
import {
  DEMO_EMAIL,
  DEMO_PASSWORD,
  completeProfile,
  demoSession,
  emptyProfile,
} from './fixtures.ts';

export type AccountScenario = 'success' | 'empty' | 'error';

export type MockAccountOptions = {
  scenario?: AccountScenario;
  /** Start already signed in as demo-user-001 (default true for success/empty). */
  signedIn?: boolean;
  /** signUp returns needsConfirmation instead of a session (email confirmation flow). */
  requireConfirmation?: boolean;
  latencyMs?: number;
  now?: () => Date;
  onSession?: SessionListener;
};

const clone = <T>(value: T): T => structuredClone(value);

export function createMockAccount(options: MockAccountOptions = {}): AccountPort & {
  /** Test/harness helper: inspect what was stored. */
  inspect(): { session: Session | null; profile: ProfileRef | null; storedPhotos: string[] };
} {
  const scenario = options.scenario ?? 'success';
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? 0;

  const users = new Map<string, { password: string; userId: string }>([
    [DEMO_EMAIL, { password: DEMO_PASSWORD, userId: demoSession.userId }],
  ]);
  let session: Session | null =
    options.signedIn === false || scenario === 'error' ? null : clone(demoSession);
  let profile: ProfileRef | null = clone(scenario === 'success' ? completeProfile : emptyProfile);
  const storedPhotos = new Set<string>(profile.bodyPhotoPath ? [profile.bodyPhotoPath] : []);

  async function step() {
    if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency));
    if (scenario === 'error') {
      throw new DomainError('UNAVAILABLE', 'No se ha podido conectar. Inténtalo de nuevo.', true);
    }
  }

  function setSession(next: Session | null) {
    session = next;
    options.onSession?.(next ? clone(next) : null);
  }

  function requireSession(): Session {
    if (!session) throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para continuar.');
    return session;
  }

  function requireProfile(): ProfileRef {
    const current = requireSession();
    if (!profile || profile.userId !== current.userId) {
      throw new DomainError('NOT_FOUND', 'No se ha encontrado tu perfil.');
    }
    return profile;
  }

  return {
    async signIn(credentials) {
      await step();
      const { email, password } = parseCredentials(credentials);
      const user = users.get(email);
      if (!user || user.password !== password) {
        throw new DomainError('INVALID_CREDENTIALS', 'El email o la contraseña no son correctos.');
      }
      const next = { ...demoSession, userId: user.userId };
      setSession(next);
      return clone(next);
    },

    async signUp(credentials) {
      await step();
      const { email, password } = parseCredentials(credentials);
      if (users.has(email)) {
        throw new DomainError('EMAIL_TAKEN', 'Ya existe una cuenta con este email.');
      }
      const userId = 'fixture-user-' + (users.size + 1).toString().padStart(3, '0');
      users.set(email, { password, userId });
      profile = { ...clone(emptyProfile), id: 'profile-' + userId, userId };
      if (options.requireConfirmation) return { session: null, needsConfirmation: true };
      const next = { ...demoSession, userId, accessToken: 'fixture-token-' + userId };
      setSession(next);
      return { session: clone(next), needsConfirmation: false };
    },

    async signOut() {
      await step();
      setSession(null);
    },

    async getSession() {
      await step();
      return session ? clone(session) : null;
    },

    async getProfile() {
      await step();
      return clone(requireProfile());
    },

    async updateProfile(update) {
      await step();
      const current = requireProfile();
      const safe = parseProfileUpdate(update);
      if (safe.consent && !safe.consent.adultConfirmed) {
        throw new DomainError('CONSENT_REQUIRED', 'Debes confirmar que eres mayor de edad.');
      }
      profile = parseProfile({ ...current, ...safe }, current.userId);
      return clone(profile);
    },

    async uploadBodyPhoto(photo) {
      await step();
      const current = requireProfile();
      if (!hasValidConsent(current.consent)) {
        throw new DomainError(
          'CONSENT_REQUIRED',
          'Acepta el consentimiento antes de subir tu foto.',
        );
      }
      const safe = parseBodyPhotoUpload(photo);
      const path = bodyPhotoPathFor(current.userId, safe.mimeType, now().toISOString());
      storedPhotos.add(path);
      if (current.bodyPhotoPath) storedPhotos.delete(current.bodyPhotoPath);
      profile = parseProfile(
        { ...current, bodyPhotoPath: path, bodyPhotoAsset: undefined },
        current.userId,
      );
      return clone(profile);
    },

    async deleteBodyPhoto() {
      await step();
      const current = requireProfile();
      if (current.bodyPhotoPath) storedPhotos.delete(current.bodyPhotoPath);
      profile = { ...current, bodyPhotoPath: null, bodyPhotoAsset: null };
      return clone(profile);
    },

    async deleteAccount() {
      await step();
      const current = requireSession();
      for (const [email, user] of users) if (user.userId === current.userId) users.delete(email);
      storedPhotos.clear();
      profile = null;
      setSession(null);
    },

    inspect() {
      return { session: clone(session), profile: clone(profile), storedPhotos: [...storedPhotos] };
    },
  };
}
