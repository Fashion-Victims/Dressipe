import { result, unwrap } from './index.ts';
import type {
  AccountPort,
  BodyCheckRequest,
  BodyCheckResult,
  BodyPhotoUpload,
  CityRef,
  ProfileRef,
  ProfileUpdate,
  Result,
  Session,
} from './index.ts';

/**
 * Profile operations of block A (#15, #18, #72). Auth lives in AccountPort (index.ts, US-01.x).
 * Implemented by the fixture mock and by the real Supabase adapter; screens see only this.
 */
export interface ProfilePort {
  getProfile(): Promise<ProfileRef>;
  updateProfile(update: ProfileUpdate): Promise<ProfileRef>;
  uploadBodyPhoto(photo: BodyPhotoUpload): Promise<ProfileRef>;
  deleteBodyPhoto(): Promise<ProfileRef>;
  /** v1.1 additive (US-16): private profile picture in `avatars/<userId>/`. */
  uploadAvatar(photo: BodyPhotoUpload): Promise<ProfileRef>;
  deleteAvatar(): Promise<ProfileRef>;
  deleteAccount(): Promise<void>;
}

type Published<P> = {
  [K in keyof P]: P[K] extends (...args: infer A) => Promise<infer R>
    ? (...args: A) => Promise<Result<R>>
    : never;
};

/** Public producer ports for other domains: every call keeps the Result<T> envelope. */
export type PublicAccountPort = Published<AccountPort>;
export type PublicProfilePort = Published<ProfilePort>;

export function publishAccountPort(port: AccountPort): PublicAccountPort {
  return {
    signIn: (credentials) => result(() => port.signIn(credentials)),
    signUp: (credentials) => result(() => port.signUp(credentials)),
    signInDemo: () => result(() => port.signInDemo()),
    signOut: () => result(() => port.signOut()),
    getSession: () => result(() => port.getSession()),
    getProfile: () => result(() => port.getProfile()),
  };
}

export function consumePublicAccount(port: PublicAccountPort): AccountPort {
  return {
    signIn: async (credentials) => unwrap(await port.signIn(credentials)),
    signUp: async (credentials) => unwrap(await port.signUp(credentials)),
    signInDemo: async () => unwrap(await port.signInDemo()),
    signOut: async () => unwrap(await port.signOut()),
    getSession: async () => unwrap(await port.getSession()),
    getProfile: async () => unwrap(await port.getProfile()),
  };
}

export function publishProfilePort(port: ProfilePort): PublicProfilePort {
  return {
    getProfile: () => result(() => port.getProfile()),
    updateProfile: (update) => result(() => port.updateProfile(update)),
    uploadBodyPhoto: (photo) => result(() => port.uploadBodyPhoto(photo)),
    deleteBodyPhoto: () => result(() => port.deleteBodyPhoto()),
    uploadAvatar: (photo) => result(() => port.uploadAvatar(photo)),
    deleteAvatar: () => result(() => port.deleteAvatar()),
    deleteAccount: () => result(() => port.deleteAccount()),
  };
}

export function consumePublicProfile(port: PublicProfilePort): ProfilePort {
  return {
    getProfile: async () => unwrap(await port.getProfile()),
    updateProfile: async (update) => unwrap(await port.updateProfile(update)),
    uploadBodyPhoto: async (photo) => unwrap(await port.uploadBodyPhoto(photo)),
    deleteBodyPhoto: async () => unwrap(await port.deleteBodyPhoto()),
    uploadAvatar: async (photo) => unwrap(await port.uploadAvatar(photo)),
    deleteAvatar: async () => unwrap(await port.deleteAvatar()),
    deleteAccount: async () => unwrap(await port.deleteAccount()),
  };
}

// ---------- Foreign ports consumed by A (implemented by C; doubled locally) ----------

/** C · searchCities(query) → CityRef[] (used by the style & city screen, #14). */
export interface GeocodingPort {
  searchCities(query: string): Promise<Result<CityRef[]>>;
}

/** US-03 (#19): asks the `check-body-photo` Edge Function whether one full body is visible. */
export interface BodyPhotoCheckPort {
  check(request: BodyCheckRequest): Promise<BodyCheckResult>;
}

/** Gives profile/try-on adapters the current verified session (from AccountPort.getSession). */
export type SessionSource = () => Promise<Session | null>;
