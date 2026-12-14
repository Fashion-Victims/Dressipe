// US-01.3 (#12): fixture adapter for e-mail links. No network: "sent" e-mails go to an outbox
// that tests and the demo UI can open.
import {
  AUTH_CALLBACK_PATH,
  AccountError,
  RESET_PASSWORD_PATH,
  linkError,
} from '../../contracts/account/index.ts';
import type {
  AuthLinkPort,
  AuthLinkType,
  CompletedAuthLink,
  Session,
} from '../../contracts/account/index.ts';
import { validEmail, validNewPassword } from './authLinksApi.ts';

export const DEMO_LINK_TTL_MS = 60 * 60 * 1000;

export type DemoEmail = {
  email: string;
  type: AuthLinkType;
  /** Internal route with query params, e.g. /auth/reset-password?token_hash=…&type=recovery */
  url: string;
  tokenHash: string;
};

type IssuedLink = { email: string; type: AuthLinkType; expiresAt: number; used: boolean };

export function createDemoAuthLinks(options: { now?: () => number; ttlMs?: number } = {}) {
  const { now = Date.now, ttlMs = DEMO_LINK_TTL_MS } = options;
  const issued = new Map<string, IssuedLink>();
  const outbox: DemoEmail[] = [];
  const passwords = new Map<string, string>();
  let recovery: Session | null = null;
  let counter = 0;

  function issue(email: string, type: AuthLinkType, path: string) {
    counter += 1;
    const tokenHash = 'demo-' + type + '-' + counter;
    issued.set(tokenHash, { email, type, expiresAt: now() + ttlMs, used: false });
    outbox.push({
      email,
      type,
      tokenHash,
      url: path + '?token_hash=' + tokenHash + '&type=' + type,
    });
  }

  const port: AuthLinkPort = {
    async requestPasswordReset(email) {
      issue(validEmail(email), 'recovery', RESET_PASSWORD_PATH);
    },

    async resendConfirmation(email) {
      issue(validEmail(email), 'signup', AUTH_CALLBACK_PATH);
    },

    async completeAuthLink(link): Promise<CompletedAuthLink> {
      if (link.kind === 'error') throw linkError(link.code);
      if (link.kind !== 'token_hash') throw linkError('LINK_INVALID');
      const entry = issued.get(link.tokenHash);
      if (!entry || entry.type !== link.type) throw linkError('LINK_INVALID');
      if (entry.used) throw linkError('LINK_USED');
      if (now() > entry.expiresAt) throw linkError('LINK_EXPIRED');
      entry.used = true;
      const session: Session = {
        userId: 'user-link-' + link.tokenHash,
        email: entry.email,
        accessToken: 'session-' + link.tokenHash,
        isDemo: true,
      };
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
      passwords.set(recovery.email, value);
      recovery = null;
    },
  };

  return {
    ...port,
    outbox: () => outbox.slice(),
    lastEmail: () => outbox[outbox.length - 1] ?? null,
    passwordChangedFor: (email: string) => passwords.has(email),
  };
}

export type DemoAuthLinks = ReturnType<typeof createDemoAuthLinks>;
