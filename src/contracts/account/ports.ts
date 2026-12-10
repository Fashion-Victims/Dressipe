import { result, unwrap } from './index.ts';
import type {
  CityRef,
  Credentials,
  ProfileRef,
  ProfileUpdate,
  BodyPhotoUpload,
  Result,
  Session,
  SignUpOutcome,
} from './index.ts';

/**
 * Internal port (exceptions). Implemented by the fixture mock and by the
 * real Supabase adapter; screens depend only on this interface.
 */
export interface AccountPort {
  signIn(credentials: Credentials): Promise<Session>;
  signUp(credentials: Credentials): Promise<SignUpOutcome>;
  signOut(): Promise<void>;
  getSession(): Promise<Session | null>;
  getProfile(): Promise<ProfileRef>;
  updateProfile(update: ProfileUpdate): Promise<ProfileRef>;
  uploadBodyPhoto(photo: BodyPhotoUpload): Promise<ProfileRef>;
  deleteBodyPhoto(): Promise<ProfileRef>;
  deleteAccount(): Promise<void>;
}

/** Public producer port for other domains: every call keeps the Result<T> envelope. */
export type PublicAccountPort = {
  [K in keyof AccountPort]: AccountPort[K] extends (...args: infer A) => Promise<infer R>
    ? (...args: A) => Promise<Result<R>>
    : never;
};

export function publishAccountPort(port: AccountPort): PublicAccountPort {
  return {
    signIn: (credentials) => result(() => port.signIn(credentials)),
    signUp: (credentials) => result(() => port.signUp(credentials)),
    signOut: () => result(() => port.signOut()),
    getSession: () => result(() => port.getSession()),
    getProfile: () => result(() => port.getProfile()),
    updateProfile: (update) => result(() => port.updateProfile(update)),
    uploadBodyPhoto: (photo) => result(() => port.uploadBodyPhoto(photo)),
    deleteBodyPhoto: () => result(() => port.deleteBodyPhoto()),
    deleteAccount: () => result(() => port.deleteAccount()),
  };
}

export function consumePublicAccount(port: PublicAccountPort): AccountPort {
  return {
    signIn: async (credentials) => unwrap(await port.signIn(credentials)),
    signUp: async (credentials) => unwrap(await port.signUp(credentials)),
    signOut: async () => unwrap(await port.signOut()),
    getSession: async () => unwrap(await port.getSession()),
    getProfile: async () => unwrap(await port.getProfile()),
    updateProfile: async (update) => unwrap(await port.updateProfile(update)),
    uploadBodyPhoto: async (photo) => unwrap(await port.uploadBodyPhoto(photo)),
    deleteBodyPhoto: async () => unwrap(await port.deleteBodyPhoto()),
    deleteAccount: async () => unwrap(await port.deleteAccount()),
  };
}

// ---------- Foreign ports consumed by A (implemented by C; doubled locally) ----------

/** C · searchCities(query) → CityRef[] (used by the style & city screen, #14). */
export interface GeocodingPort {
  searchCities(query: string): Promise<Result<CityRef[]>>;
}

/** Listener so other domains can receive the verified session (e.g. B's configureWardrobeSession). */
export type SessionListener = (session: Session | null) => void;
