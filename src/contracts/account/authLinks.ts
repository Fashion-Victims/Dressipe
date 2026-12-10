// US-01.3 (#12): pure contract for e-mail auth links (confirmation and password recovery).
// No React Native imports: this file runs under `node --test`.
import { DomainError } from './result.ts';
import type { Session } from './index.ts';

export const AUTH_CALLBACK_PATH = '/auth/callback';
export const RESET_PASSWORD_PATH = '/auth/reset-password';

/** Internal routes a link may send the user to after it is validated. Anything else is ignored. */
export const AUTH_REDIRECT_ALLOWLIST = [
  '/today',
  '/onboarding/style',
  '/onboarding/body-photo',
  '/profile',
  RESET_PASSWORD_PATH,
] as const;
export type AuthRedirect = (typeof AUTH_REDIRECT_ALLOWLIST)[number];

export const AUTH_LINK_TYPES = [
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
] as const;
export type AuthLinkType = (typeof AUTH_LINK_TYPES)[number];

export type AuthLinkErrorCode = 'LINK_INVALID' | 'LINK_EXPIRED' | 'LINK_USED';

export type ParsedAuthLink =
  | {
      kind: 'tokens';
      type: AuthLinkType;
      accessToken: string;
      refreshToken: string;
      expiresIn?: number;
      next: AuthRedirect | null;
    }
  | { kind: 'token_hash'; type: AuthLinkType; tokenHash: string; next: AuthRedirect | null }
  | { kind: 'error'; code: AuthLinkErrorCode }
  | { kind: 'none' };

export type CompletedAuthLink = { type: AuthLinkType; session: Session };

export interface AuthLinkPort {
  /** Always resolves for a valid email, so the UI never reveals whether an account exists. */
  requestPasswordReset(email: string): Promise<void>;
  resendConfirmation(email: string): Promise<void>;
  /** Validates the link with Auth, stores the session and marks the link as consumed. */
  completeAuthLink(link: ParsedAuthLink): Promise<CompletedAuthLink>;
  /** True while a validated recovery session is waiting for a new password. */
  hasRecoverySession(): boolean;
  /** Needs a recovery session. Ends it afterwards: the user signs in with the new password. */
  updatePassword(password: string): Promise<void>;
}

export const LINK_MESSAGES: Record<AuthLinkErrorCode, string> = {
  LINK_INVALID: 'Este enlace no es válido. Pide uno nuevo.',
  LINK_EXPIRED: 'Este enlace ha caducado. Pide uno nuevo.',
  LINK_USED: 'Este enlace ya se ha usado. Si lo necesitas, pide uno nuevo.',
};

export function linkError(code: AuthLinkErrorCode): DomainError {
  return new DomainError(code, LINK_MESSAGES[code]);
}

/** Returns the route only if it is an exact internal path from the allowlist. */
export function safeRedirect(value: unknown): AuthRedirect | null {
  if (typeof value !== 'string') return null;
  return (AUTH_REDIRECT_ALLOWLIST as readonly string[]).includes(value)
    ? (value as AuthRedirect)
    : null;
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part.replace(/\+/g, ' '));
  } catch {
    return '';
  }
}

function parsePairs(text: string, into: Record<string, string>) {
  for (const pair of text.split('&')) {
    if (!pair) continue;
    const at = pair.indexOf('=');
    const key = decode(at === -1 ? pair : pair.slice(0, at));
    if (key) into[key] = decode(at === -1 ? '' : pair.slice(at + 1));
  }
}

/** Reads query and fragment params from any URL (web, dressipe:// or Expo dev). Fragment wins. */
export function linkParamsFromUrl(url: string | null | undefined): Record<string, string> {
  const params: Record<string, string> = {};
  if (!url) return params;
  const hashAt = url.indexOf('#');
  const beforeHash = hashAt === -1 ? url : url.slice(0, hashAt);
  const queryAt = beforeHash.indexOf('?');
  if (queryAt !== -1) parsePairs(beforeHash.slice(queryAt + 1), params);
  if (hashAt !== -1) parsePairs(url.slice(hashAt + 1), params);
  return params;
}

const LINK_KEYS = ['access_token', 'token_hash', 'code', 'error', 'error_code'];

export function hasAuthLinkParams(params: Record<string, unknown>): boolean {
  return LINK_KEYS.some((key) => typeof params[key] === 'string' && params[key] !== '');
}

function errorCodeFrom(params: Record<string, string>): AuthLinkErrorCode {
  const code = (params.error_code ?? params.error ?? '').toLowerCase();
  const description = (params.error_description ?? '').toLowerCase();
  if (code === 'otp_expired' || code === 'flow_state_expired' || /expired/.test(description)) {
    return 'LINK_EXPIRED';
  }
  if (/already|used|consumed/.test(description)) return 'LINK_USED';
  return 'LINK_INVALID';
}

function isLinkType(value: unknown): value is AuthLinkType {
  return typeof value === 'string' && (AUTH_LINK_TYPES as readonly string[]).includes(value);
}

/** Turns link params into a typed link. Unknown or partial links become LINK_INVALID. */
export function parseAuthLink(input: Record<string, unknown>): ParsedAuthLink {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === 'string') params[key] = value;
    else if (Array.isArray(value) && typeof value[0] === 'string') params[key] = value[0];
  }
  if (!hasAuthLinkParams(params)) return { kind: 'none' };
  if (params.error || params.error_code) return { kind: 'error', code: errorCodeFrom(params) };

  const next = safeRedirect(params.next);
  const type = params.type;
  if (params.access_token) {
    if (!params.refresh_token || !isLinkType(type)) return { kind: 'error', code: 'LINK_INVALID' };
    const expiresIn = Number(params.expires_in);
    return {
      kind: 'tokens',
      type,
      accessToken: params.access_token,
      refreshToken: params.refresh_token,
      ...(Number.isFinite(expiresIn) && expiresIn > 0 ? { expiresIn } : {}),
      next,
    };
  }
  if (params.token_hash) {
    if (!isLinkType(type)) return { kind: 'error', code: 'LINK_INVALID' };
    return { kind: 'token_hash', type, tokenHash: params.token_hash, next };
  }
  // A PKCE `code` needs a verifier this client never created: treat it as invalid.
  return { kind: 'error', code: 'LINK_INVALID' };
}

/** Short non-secret fingerprint, so consumed links can be remembered without storing tokens. */
export function linkFingerprint(link: ParsedAuthLink): string | null {
  const secret =
    link.kind === 'tokens' ? link.accessToken : link.kind === 'token_hash' ? link.tokenHash : null;
  if (!secret) return null;
  let hash = 0x811c9dc5;
  for (let i = 0; i < secret.length; i += 1) {
    hash ^= secret.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return link.kind + ':' + hash.toString(16) + ':' + secret.length;
}
