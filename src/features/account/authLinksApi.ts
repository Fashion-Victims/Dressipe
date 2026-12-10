// US-01.3 (#12): Supabase Auth adapter for confirmation and recovery links (GoTrue REST).
import {
  AccountError,
  DomainError,
  PASSWORD_MIN_LENGTH,
  isValidEmail,
  linkError,
  linkFingerprint,
  normalizeEmail,
} from '../../contracts/account/index.ts';
import type {
  AuthLinkPort,
  CompletedAuthLink,
  ParsedAuthLink,
  Session,
} from '../../contracts/account/index.ts';
import { SESSION_KEY } from './api.ts';
import type { SessionStore } from './sessionStoreCore.ts';

export const CONSUMED_LINKS_KEY = 'dressipe:account:consumed-links';
const CONSUMED_LIMIT = 20;

export type AuthRedirectUrls = { callback: string; resetPassword: string };

export type SupabaseAuthLinksOptions = {
  url: string;
  publishableKey: string;
  sessionStore: SessionStore;
  /** Absolute URLs Supabase sends in the e-mails; they must be in the project's redirect allowlist. */
  redirectTo: AuthRedirectUrls;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function errorCodeOf(body: unknown): string {
  if (!isRecord(body)) return '';
  for (const key of ['error_code', 'error']) {
    if (typeof body[key] === 'string') return (body[key] as string).toLowerCase();
  }
  return '';
}

export function validEmail(value: string): string {
  const email = normalizeEmail(value ?? '');
  if (!isValidEmail(email)) throw new AccountError('INVALID_EMAIL', 'Ese email no parece válido.');
  return email;
}

export function validNewPassword(value: string): string {
  if (typeof value !== 'string' || value.length < PASSWORD_MIN_LENGTH) {
    throw new AccountError(
      'WEAK_PASSWORD',
      'La contraseña debe tener al menos ' + PASSWORD_MIN_LENGTH + ' caracteres.',
    );
  }
  return value;
}

export function createSupabaseAuthLinks(options: SupabaseAuthLinksOptions): AuthLinkPort {
  const { sessionStore, fetcher = fetch, timeoutMs = 20000, now = Date.now } = options;
  const base = options.url.replace(/\/$/, '');
  if (!/^https:\/\//.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(base)) {
    throw new AccountError('UNAVAILABLE', 'La conexión con Supabase requiere HTTPS.');
  }
  if (!options.publishableKey.trim()) {
    throw new AccountError('UNAVAILABLE', 'Falta la clave pública de Supabase.');
  }
  let recovery: Session | null = null;

  async function send(path: string, init: RequestInit, token?: string): Promise<Response> {
    try {
      return await fetcher(base + path, {
        ...init,
        headers: {
          apikey: options.publishableKey,
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new AccountError('NETWORK', 'No hay conexión. Inténtalo de nuevo.', true);
    }
  }

  /** Sending e-mails: only rate limits and outages are shown, so accounts cannot be enumerated. */
  async function sendEmail(path: string, body: Record<string, string>, redirect: string) {
    const response = await send(path + '?redirect_to=' + encodeURIComponent(redirect), {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (response.ok) return;
    if (response.status === 429) {
      throw new DomainError('RATE_LIMITED', 'Has pedido varios enlaces. Espera un minuto.', true);
    }
    if (response.status >= 500) {
      throw new AccountError('UNAVAILABLE', 'No hemos podido enviar el correo.', true);
    }
  }

  async function readConsumed(): Promise<string[]> {
    try {
      const value = JSON.parse((await sessionStore.getItem(CONSUMED_LINKS_KEY)) ?? '[]');
      return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
    } catch {
      return [];
    }
  }

  async function rememberConsumed(fingerprint: string) {
    const list = [fingerprint, ...(await readConsumed()).filter((item) => item !== fingerprint)];
    await sessionStore.setItem(CONSUMED_LINKS_KEY, JSON.stringify(list.slice(0, CONSUMED_LIMIT)));
  }

  function toSession(user: unknown, tokens: Record<string, unknown>): Session {
    if (!isRecord(user) || typeof user.id !== 'string' || typeof user.email !== 'string') {
      throw new AccountError('UNAVAILABLE', 'La respuesta de Auth no es válida.', true);
    }
    const session: Session = {
      userId: user.id,
      email: user.email,
      accessToken: tokens.access_token as string,
      isDemo: false,
    };
    if (typeof tokens.refresh_token === 'string') session.refreshToken = tokens.refresh_token;
    if (typeof tokens.expires_in === 'number') {
      session.expiresAt = now() + tokens.expires_in * 1000;
    }
    return session;
  }

  async function verify(link: Extract<ParsedAuthLink, { kind: 'token_hash' }>) {
    const response = await send('/auth/v1/verify', {
      method: 'POST',
      body: JSON.stringify({ type: link.type, token_hash: link.tokenHash }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status >= 500) {
        throw new AccountError('UNAVAILABLE', 'No hemos podido validar el enlace.', true);
      }
      const code = errorCodeOf(body);
      throw linkError(
        code === 'otp_expired' || code === 'flow_state_expired' ? 'LINK_EXPIRED' : 'LINK_INVALID',
      );
    }
    if (!isRecord(body) || typeof body.access_token !== 'string') {
      throw new AccountError('UNAVAILABLE', 'La respuesta de Auth no es válida.', true);
    }
    return toSession(body.user, body);
  }

  async function fromTokens(link: Extract<ParsedAuthLink, { kind: 'tokens' }>) {
    const response = await send('/auth/v1/user', { method: 'GET' }, link.accessToken);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) throw linkError('LINK_EXPIRED');
      if (response.status >= 500) {
        throw new AccountError('UNAVAILABLE', 'No hemos podido validar el enlace.', true);
      }
      throw linkError('LINK_INVALID');
    }
    return toSession(await response.json().catch(() => null), {
      access_token: link.accessToken,
      refresh_token: link.refreshToken,
      ...(link.expiresIn ? { expires_in: link.expiresIn } : {}),
    });
  }

  return {
    async requestPasswordReset(email) {
      await sendEmail(
        '/auth/v1/recover',
        { email: validEmail(email) },
        options.redirectTo.resetPassword,
      );
    },

    async resendConfirmation(email) {
      await sendEmail(
        '/auth/v1/resend',
        { type: 'signup', email: validEmail(email) },
        options.redirectTo.callback,
      );
    },

    async completeAuthLink(link): Promise<CompletedAuthLink> {
      if (link.kind === 'error') throw linkError(link.code);
      const fingerprint = linkFingerprint(link);
      if (link.kind === 'none' || !fingerprint) throw linkError('LINK_INVALID');
      if ((await readConsumed()).includes(fingerprint)) throw linkError('LINK_USED');

      const session = link.kind === 'token_hash' ? await verify(link) : await fromTokens(link);
      await rememberConsumed(fingerprint);
      await sessionStore.setItem(SESSION_KEY, JSON.stringify(session));
      recovery = link.type === 'recovery' ? session : null;
      return { type: link.type, session };
    },

    hasRecoverySession() {
      return recovery !== null;
    },

    async updatePassword(password) {
      const value = validNewPassword(password);
      if (!recovery) {
        throw new AccountError('AUTH_REQUIRED', 'Abre el enlace de recuperación de tu correo.');
      }
      const response = await send(
        '/auth/v1/user',
        { method: 'PUT', body: JSON.stringify({ password: value }) },
        recovery.accessToken,
      );
      if (!response.ok) {
        const code = errorCodeOf(await response.json().catch(() => null));
        if (response.status === 401 || response.status === 403) {
          recovery = null;
          throw linkError('LINK_EXPIRED');
        }
        if (code === 'same_password') {
          throw new DomainError('SAME_PASSWORD', 'Elige una contraseña distinta de la anterior.');
        }
        if (code === 'weak_password') {
          throw new AccountError('WEAK_PASSWORD', 'Esa contraseña es demasiado débil.');
        }
        throw new AccountError(
          'UNAVAILABLE',
          'No hemos podido cambiar la contraseña.',
          response.status >= 500 || response.status === 429,
        );
      }
      // The recovery session ends here: the user signs in again with the new password.
      const token = recovery.accessToken;
      recovery = null;
      try {
        await send('/auth/v1/logout', { method: 'POST' }, token);
      } catch {
        // Local sign-out still happens below.
      }
      await sessionStore.removeItem(SESSION_KEY);
    },
  };
}
