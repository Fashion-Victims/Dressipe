/**
 * In-memory fixture implementation of ProfilePort. No network, no credentials.
 * Auth in fixture mode is the demo store (demoAccount.ts); this mock covers profile,
 * consent, body photo and account deletion with the same rules as the real adapter.
 */
import {
  DomainError,
  avatarPathFor,
  bodyPhotoPathFor,
  hasValidConsent,
  parseAvatarUpload,
  parseBodyPhotoUpload,
  parseProfile,
  parseProfileUpdate,
} from '../../contracts/account/index.ts';
import type { ProfileRef } from '../../contracts/account/index.ts';
import type { ProfilePort, SessionSource } from '../../contracts/account/ports.ts';
import { completeProfile, demoSession, emptyProfile } from './fixtures.ts';

export type ProfileScenario = 'success' | 'empty' | 'error';

export type MockProfileOptions = {
  scenario?: ProfileScenario;
  /** Session provider, e.g. () => account.getSession(). Defaults to the demo session. */
  session?: SessionSource;
  latencyMs?: number;
  now?: () => Date;
  /** Name typed at sign-up (demo store), copied into a new profile like handle_new_user(). */
  signUpName?: (userId: string) => string | undefined;
};

/**
 * Offline demo only: avatar storage path → local picked URI, so the screen can show the picture
 * without a backend. Live mode signs `avatars/<uid>/…` URLs instead.
 */
const demoAvatarUris = new Map<string, string>();
export function demoAvatarUri(path: string): string | undefined {
  return demoAvatarUris.get(path);
}

/** Same for the body photo. The seeded demo photo has no file, so the profile shows the icon. */
const demoBodyPhotoUris = new Map<string, string>();
export function demoBodyPhotoUri(path: string): string | undefined {
  return demoBodyPhotoUris.get(path);
}

const clone = <T>(value: T): T => structuredClone(value);

export function createMockProfile(options: MockProfileOptions = {}): ProfilePort & {
  /** Test/harness helper: inspect what was stored. */
  inspect(): {
    profile: ProfileRef | null;
    storedPhotos: string[];
    storedAvatars: string[];
    deleted: boolean;
  };
} {
  const scenario = options.scenario ?? 'success';
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? 0;
  const session = options.session ?? (async () => demoSession);

  const seed = clone(scenario === 'success' ? completeProfile : emptyProfile);
  // One profile per user, like profiles.user_id. A new user gets an empty profile on first
  // access, as the on_auth_user_created trigger does in Supabase.
  const profiles = new Map<string, ProfileRef>([[seed.userId, seed]]);
  let activeUserId = seed.userId;
  let profile: ProfileRef | null = seed;
  const storedPhotos = new Set<string>(seed.bodyPhotoPath ? [seed.bodyPhotoPath] : []);
  const storedAvatars = new Set<string>(seed.avatarAsset ? [seed.avatarAsset.path] : []);
  let deleted = false;
  let counter = 0;

  async function current(): Promise<ProfileRef> {
    if (latency > 0) await new Promise((resolve) => setTimeout(resolve, latency));
    if (scenario === 'error') {
      throw new DomainError(
        'UNAVAILABLE',
        'No se ha podido cargar tu perfil. Inténtalo de nuevo.',
        true,
      );
    }
    const active = await session();
    if (!active || deleted) {
      throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para continuar.');
    }
    if (!profiles.has(active.userId)) {
      counter += 1;
      profiles.set(active.userId, {
        ...clone(emptyProfile),
        id: 'profile-' + counter,
        userId: active.userId,
        displayName: options.signUpName?.(active.userId) ?? null,
      });
    }
    activeUserId = active.userId;
    profile = profiles.get(active.userId) as ProfileRef;
    return profile;
  }

  function store(next: ProfileRef): ProfileRef {
    profiles.set(activeUserId, next);
    profile = next;
    return next;
  }

  return {
    async getProfile() {
      return clone(await current());
    },

    async updateProfile(update) {
      const before = await current();
      const safe = parseProfileUpdate(update);
      if (safe.consent && !safe.consent.adultConfirmed) {
        throw new DomainError('CONSENT_REQUIRED', 'Debes confirmar que eres mayor de edad.');
      }
      return clone(store(parseProfile({ ...before, ...safe }, before.userId)));
    },

    async uploadBodyPhoto(photo) {
      const before = await current();
      if (!hasValidConsent(before.consent)) {
        throw new DomainError(
          'CONSENT_REQUIRED',
          'Acepta el consentimiento antes de subir tu foto.',
        );
      }
      const safe = parseBodyPhotoUpload(photo);
      const path = bodyPhotoPathFor(before.userId, safe.mimeType, now().toISOString());
      storedPhotos.add(path);
      demoBodyPhotoUris.set(path, safe.uri);
      const old = before.bodyPhotoPath;
      if (old && old !== path) {
        storedPhotos.delete(old);
        demoBodyPhotoUris.delete(old);
      }
      return clone(
        store(
          parseProfile(
            { ...before, bodyPhotoPath: path, bodyPhotoAsset: undefined },
            before.userId,
          ),
        ),
      );
    },

    async deleteBodyPhoto() {
      const before = await current();
      if (before.bodyPhotoPath) {
        storedPhotos.delete(before.bodyPhotoPath);
        demoBodyPhotoUris.delete(before.bodyPhotoPath);
      }
      return clone(store({ ...before, bodyPhotoPath: null, bodyPhotoAsset: null }));
    },

    async uploadAvatar(photo) {
      const before = await current();
      const safe = parseAvatarUpload(photo);
      const path = avatarPathFor(before.userId, safe.mimeType, now().toISOString());
      storedAvatars.add(path);
      demoAvatarUris.set(path, safe.uri);
      const old = before.avatarAsset?.path;
      if (old && old !== path) {
        storedAvatars.delete(old);
        demoAvatarUris.delete(old);
      }
      return clone(
        store(parseProfile({ ...before, avatarAsset: { bucket: 'avatars', path } }, before.userId)),
      );
    },

    async deleteAvatar() {
      const before = await current();
      if (before.avatarAsset) {
        storedAvatars.delete(before.avatarAsset.path);
        demoAvatarUris.delete(before.avatarAsset.path);
      }
      return clone(store({ ...before, avatarAsset: null }));
    },

    async deleteAccount() {
      const before = await current();
      if (before.avatarAsset) demoAvatarUris.delete(before.avatarAsset.path);
      if (before.bodyPhotoPath) demoBodyPhotoUris.delete(before.bodyPhotoPath);
      storedAvatars.clear();
      storedPhotos.clear();
      profiles.delete(activeUserId);
      profile = null;
      deleted = true;
    },

    inspect() {
      return {
        profile: clone(profile),
        storedPhotos: [...storedPhotos],
        storedAvatars: [...storedAvatars],
        deleted,
      };
    },
  };
}
