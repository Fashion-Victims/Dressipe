/**
 * Real Supabase adapter for AccountPort (GoTrue + PostgREST + Storage + Edge Function).
 * Session persistence (SecureStore), deep links and the delete-account function itself
 * belong to #11, #12 and #72; this adapter only keeps the contract boundary.
 */
import {
  BODY_PHOTO_BUCKET,
  DomainError,
  bodyPhotoPathFor,
  hasValidConsent,
  parseBodyPhotoUpload,
  parseCredentials,
  parseProfile,
  parseProfileUpdate,
} from '../../contracts/account/index.ts';
import type { ProfileRef, ProfileUpdate, Session } from '../../contracts/account/index.ts';
import type { AccountPort, SessionListener } from '../../contracts/account/ports.ts';
import { createSupabaseHttp, isRecord } from './http.ts';
import type { SupabaseConfig } from './http.ts';

const PROFILE_COLUMNS = 'id,user_id,style_tags,city,body_photo_path,consent';

export type SupabaseAccountOptions = SupabaseConfig & {
  initialSession?: Session | null;
  onSession?: SessionListener;
  now?: () => Date;
};

/** DB row (snake_case) → contract (camelCase). The only place that knows column names. */
export function mapProfileRow(row: unknown, userId: string): ProfileRef {
  if (!isRecord(row))
    throw new DomainError('INVALID_DATA', 'La respuesta del perfil no es válida.');
  return parseProfile(
    {
      id: row.id,
      userId: row.user_id,
      styleTags: row.style_tags ?? [],
      city: row.city ?? null,
      bodyPhotoPath: row.body_photo_path ?? null,
      consent: row.consent ?? null,
    },
    userId,
  );
}

export function toProfileRow(update: ProfileUpdate): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (update.styleTags !== undefined) row.style_tags = update.styleTags;
  if (update.city !== undefined) row.city = update.city;
  if (update.consent !== undefined) row.consent = update.consent;
  return row;
}

function sessionFrom(body: unknown, now: Date): Session | null {
  if (!isRecord(body) || typeof body.access_token !== 'string') return null;
  const user = isRecord(body.user) ? body.user : null;
  if (!user || typeof user.id !== 'string') {
    throw new DomainError('INVALID_DATA', 'La respuesta de acceso no es válida.');
  }
  const session: Session = { userId: user.id, accessToken: body.access_token };
  if (typeof body.expires_in === 'number') {
    session.expiresAt = new Date(now.getTime() + body.expires_in * 1000).toISOString();
  }
  return session;
}

function mapAuthError(error: unknown): never {
  if (error instanceof DomainError) {
    if (['invalid_grant', 'invalid_credentials'].includes(error.code)) {
      throw new DomainError('INVALID_CREDENTIALS', 'El email o la contraseña no son correctos.');
    }
    if (['user_already_exists', 'email_exists'].includes(error.code)) {
      throw new DomainError('EMAIL_TAKEN', 'Ya existe una cuenta con este email.');
    }
    if (error.code === 'email_not_confirmed') {
      throw new DomainError('EMAIL_NOT_CONFIRMED', 'Confirma tu email antes de entrar.');
    }
  }
  throw error;
}

export function createSupabaseAccount(options: SupabaseAccountOptions): AccountPort {
  const http = createSupabaseHttp(options);
  const now = options.now ?? (() => new Date());
  let session: Session | null = options.initialSession ?? null;

  function setSession(next: Session | null) {
    session = next;
    options.onSession?.(next);
  }

  function requireSession(): Session {
    if (!session?.accessToken) {
      throw new DomainError('SESSION_REQUIRED', 'Inicia sesión para continuar.');
    }
    return session;
  }

  const profileQuery = (userId: string) =>
    '/rest/v1/profiles?select=' + PROFILE_COLUMNS + '&user_id=eq.' + encodeURIComponent(userId);

  async function readProfile(current: Session): Promise<ProfileRef> {
    const { body } = await http.request(profileQuery(current.userId) + '&limit=1', {
      method: 'GET',
      token: current.accessToken,
    });
    if (!Array.isArray(body) || body.length === 0) {
      throw new DomainError('NOT_FOUND', 'No se ha encontrado tu perfil.');
    }
    return mapProfileRow(body[0], current.userId);
  }

  async function patchProfile(current: Session, row: Record<string, unknown>) {
    const { body } = await http.request(profileQuery(current.userId), {
      method: 'PATCH',
      token: current.accessToken,
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(row),
    });
    if (!Array.isArray(body) || body.length === 0) {
      throw new DomainError('NOT_FOUND', 'No se ha encontrado tu perfil.');
    }
    return mapProfileRow(body[0], current.userId);
  }

  const objectUrl = (path: string) =>
    '/storage/v1/object/' +
    BODY_PHOTO_BUCKET +
    '/' +
    path.split('/').map(encodeURIComponent).join('/');

  async function removeObject(current: Session, path: string) {
    await http.request(objectUrl(path), {
      method: 'DELETE',
      token: current.accessToken,
      allow404: true,
    });
  }

  return {
    async signIn(credentials) {
      const safe = parseCredentials(credentials);
      const { body } = await http
        .request('/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(safe),
        })
        .catch(mapAuthError);
      const next = sessionFrom(body, now());
      if (!next) throw new DomainError('INVALID_DATA', 'La respuesta de acceso no es válida.');
      setSession(next);
      return next;
    },

    async signUp(credentials) {
      const safe = parseCredentials(credentials);
      const { body } = await http
        .request('/auth/v1/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(safe),
        })
        .catch(mapAuthError);
      const next = sessionFrom(body, now());
      if (next) setSession(next);
      return { session: next, needsConfirmation: next === null };
    },

    async signOut() {
      const current = session;
      setSession(null);
      if (!current) return;
      // Local sign-out always succeeds; a revoked/expired token on the server is fine.
      await http
        .request('/auth/v1/logout', { method: 'POST', token: current.accessToken })
        .catch((error) => {
          if (!(error instanceof DomainError) || error.code !== 'SESSION_EXPIRED') throw error;
        });
    },

    async getSession() {
      return session;
    },

    async getProfile() {
      return readProfile(requireSession());
    },

    async updateProfile(update) {
      const current = requireSession();
      const safe = parseProfileUpdate(update);
      if (safe.consent && !safe.consent.adultConfirmed) {
        throw new DomainError('CONSENT_REQUIRED', 'Debes confirmar que eres mayor de edad.');
      }
      return patchProfile(current, toProfileRow(safe));
    },

    async uploadBodyPhoto(photo) {
      const current = requireSession();
      const safe = parseBodyPhotoUpload(photo);
      const before = await readProfile(current);
      if (!hasValidConsent(before.consent)) {
        throw new DomainError(
          'CONSENT_REQUIRED',
          'Acepta el consentimiento antes de subir tu foto.',
        );
      }
      let blob: Blob;
      try {
        blob = await (await http.fetcher(safe.uri)).blob();
      } catch {
        throw new DomainError('INVALID_INPUT', 'No se ha podido leer la foto.');
      }
      const path = bodyPhotoPathFor(current.userId, safe.mimeType, now().toISOString());
      await http.request(objectUrl(path), {
        method: 'POST',
        token: current.accessToken,
        headers: { 'Content-Type': safe.mimeType, 'x-upsert': 'false' },
        body: blob,
      });
      let updated: ProfileRef;
      try {
        updated = await patchProfile(current, { body_photo_path: path });
      } catch (error) {
        await removeObject(current, path).catch(() => undefined); // rollback orphan upload
        throw error;
      }
      if (before.bodyPhotoPath && before.bodyPhotoPath !== path) {
        await removeObject(current, before.bodyPhotoPath).catch(() => undefined);
      }
      return updated;
    },

    async deleteBodyPhoto() {
      const current = requireSession();
      const before = await readProfile(current);
      if (before.bodyPhotoPath) await removeObject(current, before.bodyPhotoPath);
      return patchProfile(current, { body_photo_path: null });
    },

    async deleteAccount() {
      const current = requireSession();
      await http.request('/functions/v1/delete-account', {
        method: 'POST',
        token: current.accessToken,
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      setSession(null);
    },
  };
}
