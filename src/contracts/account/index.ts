import { DISPLAY_NAME_MAX, cleanDisplayName } from './profile.ts';

export type CityRef = {
  name: string;
  latitude: number;
  longitude: number;
  countryCode?: string;
};

export type ConsentRef = {
  acceptedAt: string;
  version: string;
  adultConfirmed: boolean;
};

export type ProfileRef = {
  id: string;
  userId: string;
  styleTags: string[];
  city: CityRef | null;
  bodyPhotoPath: string | null;
  consent: ConsentRef | null;
  /** v1.1 additive field (US-00.8); bodyPhotoPath stays for v1 consumers. */
  bodyPhotoAsset?: { bucket: string; path: string } | null;
  /** v1.1 additive field (US-02): favourite colour ids from FAVORITE_COLOR_OPTIONS. */
  favoriteColors?: string[];
  /** v1.1 additive field (US-16): name chosen at sign-up, editable in the profile. */
  displayName?: string | null;
  /** v1.1 additive field (US-16): private profile picture in the `avatars` bucket. */
  avatarAsset?: { bucket: string; path: string } | null;
};

export type Session = {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  isDemo: boolean;
};

export type SignUpOutcome =
  { status: 'session'; session: Session } | { status: 'confirmation_required'; email: string };

export type Credentials = {
  email: string;
  password: string;
  /** Sign-up only (v1.1 additive): stored as the profile displayName. Ignored by sign-in. */
  displayName?: string;
};

export const PASSWORD_MIN_LENGTH = 8;

export type AccountErrorCode =
  | 'INVALID_EMAIL'
  | 'WEAK_PASSWORD'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_IN_USE'
  | 'INVALID_NAME'
  | 'AUTH_REQUIRED'
  | 'NETWORK'
  | 'UNAVAILABLE';

export class AccountError extends Error {
  code: AccountErrorCode;
  retryable: boolean;
  constructor(code: AccountErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'AccountError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

export function validateCredentials(value: { email?: unknown; password?: unknown }): Credentials {
  if (typeof value.email !== 'string') {
    throw new AccountError('INVALID_EMAIL', 'Escribe tu email.');
  }
  const email = normalizeEmail(value.email);
  if (!isValidEmail(email)) {
    throw new AccountError('INVALID_EMAIL', 'Ese email no parece válido.');
  }
  if (typeof value.password !== 'string' || value.password.length < PASSWORD_MIN_LENGTH) {
    throw new AccountError(
      'WEAK_PASSWORD',
      'La contraseña debe tener al menos ' + PASSWORD_MIN_LENGTH + ' caracteres.',
    );
  }
  return { email, password: value.password };
}

/** Sign-up needs a name as well (US-16); sign-in keeps using validateCredentials. */
export function validateSignUp(value: {
  email?: unknown;
  password?: unknown;
  displayName?: unknown;
}): Credentials & { displayName: string } {
  const displayName = cleanDisplayName(value.displayName);
  if (displayName === null) {
    throw new AccountError(
      'INVALID_NAME',
      'Escribe tu nombre (máximo ' + DISPLAY_NAME_MAX + ' caracteres).',
    );
  }
  return { ...validateCredentials(value), displayName };
}

export interface AccountPort {
  signIn(credentials: Credentials): Promise<Session>;
  signUp(credentials: Credentials): Promise<SignUpOutcome>;
  signInDemo(): Promise<Session>;
  signOut(): Promise<void>;
  getSession(): Promise<Session | null>;
  getProfile(): Promise<ProfileRef | null>;
}

// ---------- US-00.8 kit: additive v1.1 contract (profile, consent, body photo, Result<T>) ----------
export * from './result.ts';
export * from './profile.ts';
export * from './authLinks.ts';
export * from './style.ts';
export * from './bodyPhotoCheck.ts';
