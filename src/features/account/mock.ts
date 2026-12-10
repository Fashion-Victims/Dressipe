/**
 * In-memory fixture implementation of ProfilePort. No network, no credentials.
 * Auth in fixture mode is the demo store (demoAccount.ts); this mock covers profile,
 * consent, body photo and account deletion with the same rules as the real adapter.
 */
import {
  DomainError,
  bodyPhotoPathFor,
  hasValidConsent,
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
};

const clone = <T>(value: T): T => structuredClone(value);

export function createMockProfile(options: MockProfileOptions = {}): ProfilePort & {
  /** Test/harness helper: inspect what was stored. */
  inspect(): { profile: ProfileRef | null; storedPhotos: string[]; deleted: boolean };
} {
  const scenario = options.scenario ?? 'success';
  const now = options.now ?? (() => new Date());
  const latency = options.latencyMs ?? 0;
  const session = options.session ?? (async () => demoSession);

  let profile: ProfileRef | null = clone(scenario === 'success' ? completeProfile : emptyProfile);
  const storedPhotos = new Set<string>(profile.bodyPhotoPath ? [profile.bodyPhotoPath] : []);
  let deleted = false;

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
    if (!profile || profile.userId !== active.userId) {
      throw new DomainError('NOT_FOUND', 'No se ha encontrado tu perfil.');
    }
    return profile;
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
      profile = parseProfile({ ...before, ...safe }, before.userId);
      return clone(profile);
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
      if (before.bodyPhotoPath) storedPhotos.delete(before.bodyPhotoPath);
      profile = parseProfile(
        { ...before, bodyPhotoPath: path, bodyPhotoAsset: undefined },
        before.userId,
      );
      return clone(profile);
    },

    async deleteBodyPhoto() {
      const before = await current();
      if (before.bodyPhotoPath) storedPhotos.delete(before.bodyPhotoPath);
      profile = { ...before, bodyPhotoPath: null, bodyPhotoAsset: null };
      return clone(profile);
    },

    async deleteAccount() {
      await current();
      storedPhotos.clear();
      profile = null;
      deleted = true;
    },

    inspect() {
      return { profile: clone(profile), storedPhotos: [...storedPhotos], deleted };
    },
  };
}
