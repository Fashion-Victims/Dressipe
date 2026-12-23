/**
 * Real Supabase adapter for ProfilePort (PostgREST `profiles`, Storage `body-photos`/`avatars`,
 * Edge Function `delete-account`). Auth and session persistence stay in api.ts (US-01.2);
 * this adapter receives the verified session from AccountPort.getSession().
 */
import {
  AVATAR_BUCKET,
  BODY_PHOTO_BUCKET,
  DomainError,
  avatarPathFor,
  bodyPhotoPathFor,
  hasValidConsent,
  parseAvatarUpload,
  parseBodyPhotoUpload,
  parseProfile,
  parseProfileUpdate,
} from '../../contracts/account/index.ts';
import type {
  BodyPhotoUpload,
  ProfileRef,
  ProfileUpdate,
  Session,
} from '../../contracts/account/index.ts';
import type { ProfilePort, SessionSource } from '../../contracts/account/ports.ts';
import { createSupabaseHttp, isRecord } from './http.ts';
import type { SupabaseConfig } from './http.ts';
import { base64ToBytes, isImageBytes, toArrayBuffer } from './photoBytes.ts';

const PROFILE_COLUMNS =
  'id,user_id,style_tags,favorite_colors,city,body_photo_path,consent,display_name,avatar_path';

export type SupabaseProfileOptions = SupabaseConfig & {
  session: SessionSource;
  now?: () => Date;
};

/**
 * DB row (snake_case) → contract (camelCase), strictly validated. Matches
 * 20261210120000_a_profiles.sql plus 20261220120000_a_profiles_name_avatar.sql.
 */
export function mapProfileRow(row: unknown, userId: string): ProfileRef {
  if (!isRecord(row))
    throw new DomainError('INVALID_DATA', 'La respuesta del perfil no es válida.');
  return parseProfile(
    {
      id: row.id,
      userId: row.user_id,
      styleTags: row.style_tags ?? [],
      favoriteColors: row.favorite_colors ?? [],
      city: row.city ?? null,
      bodyPhotoPath: row.body_photo_path ?? null,
      consent: row.consent ?? null,
      displayName: row.display_name ?? null,
      avatarPath: row.avatar_path ?? null,
    },
    userId,
  );
}

export function toProfileRow(update: ProfileUpdate): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (update.displayName !== undefined) row.display_name = update.displayName;
  if (update.styleTags !== undefined) row.style_tags = update.styleTags;
  if (update.favoriteColors !== undefined) row.favorite_colors = update.favoriteColors;
  if (update.city !== undefined) row.city = update.city;
  if (update.consent !== undefined) row.consent = update.consent;
  return row;
}

export function createSupabaseProfile(options: SupabaseProfileOptions): ProfilePort {
  const http = createSupabaseHttp(options);
  const now = options.now ?? (() => new Date());

  async function requireSession(): Promise<Session> {
    const session = await options.session();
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

  const objectUrl = (path: string, bucket: string = BODY_PHOTO_BUCKET) =>
    '/storage/v1/object/' + bucket + '/' + path.split('/').map(encodeURIComponent).join('/');

  async function removeObject(current: Session, path: string, bucket: string = BODY_PHOTO_BUCKET) {
    await http.request(objectUrl(path, bucket), {
      method: 'DELETE',
      token: current.accessToken,
      allow404: true,
    });
  }

  /**
   * Bytes to upload. Prefer the compressed base64 (Expo Go can answer «File not found» when the
   * file URI is fetched again) and never store an empty file or a text error as the photo.
   */
  async function readPhoto(photo: BodyPhotoUpload): Promise<Blob | ArrayBuffer> {
    const unreadable = () => new DomainError('INVALID_INPUT', 'No se ha podido leer la foto.');
    if (photo.base64) {
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(photo.base64);
      } catch {
        throw unreadable();
      }
      if (!isImageBytes(bytes)) throw unreadable();
      return toArrayBuffer(bytes);
    }
    let blob: Blob;
    try {
      blob = await (await http.fetcher(photo.uri)).blob();
    } catch {
      throw unreadable();
    }
    if (blob.size === 0 || blob.type.startsWith('text/')) throw unreadable();
    return blob;
  }

  return {
    async getProfile() {
      return readProfile(await requireSession());
    },

    async updateProfile(update) {
      const current = await requireSession();
      const safe = parseProfileUpdate(update);
      if (safe.consent && !safe.consent.adultConfirmed) {
        throw new DomainError('CONSENT_REQUIRED', 'Debes confirmar que eres mayor de edad.');
      }
      return patchProfile(current, toProfileRow(safe));
    },

    async uploadBodyPhoto(photo) {
      const current = await requireSession();
      const safe = parseBodyPhotoUpload(photo);
      const before = await readProfile(current);
      if (!hasValidConsent(before.consent)) {
        throw new DomainError(
          'CONSENT_REQUIRED',
          'Acepta el consentimiento antes de subir tu foto.',
        );
      }
      const blob = await readPhoto(safe);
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
      const current = await requireSession();
      const before = await readProfile(current);
      if (before.bodyPhotoPath) await removeObject(current, before.bodyPhotoPath);
      return patchProfile(current, { body_photo_path: null });
    },

    /** US-16: same upload → patch → rollback pattern as the body photo, in `avatars/<uid>/`. */
    async uploadAvatar(photo) {
      const current = await requireSession();
      const safe = parseAvatarUpload(photo);
      const before = await readProfile(current);
      const blob = await readPhoto(safe);
      const path = avatarPathFor(current.userId, safe.mimeType, now().toISOString());
      await http.request(objectUrl(path, AVATAR_BUCKET), {
        method: 'POST',
        token: current.accessToken,
        headers: { 'Content-Type': safe.mimeType, 'x-upsert': 'false' },
        body: blob,
      });
      let updated: ProfileRef;
      try {
        updated = await patchProfile(current, { avatar_path: path });
      } catch (error) {
        await removeObject(current, path, AVATAR_BUCKET).catch(() => undefined);
        throw error;
      }
      const old = before.avatarAsset?.path;
      if (old && old !== path) {
        await removeObject(current, old, AVATAR_BUCKET).catch(() => undefined);
      }
      return updated;
    },

    async deleteAvatar() {
      const current = await requireSession();
      const before = await readProfile(current);
      if (before.avatarAsset) await removeObject(current, before.avatarAsset.path, AVATAR_BUCKET);
      return patchProfile(current, { avatar_path: null });
    },

    /** Server deletes Auth, rows and buckets (#72). The caller then runs AccountPort.signOut(). */
    async deleteAccount() {
      const current = await requireSession();
      await http.request('/functions/v1/delete-account', {
        method: 'POST',
        token: current.accessToken,
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
    },
  };
}
