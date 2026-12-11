// US-01.3 (#12): pure orchestration for /auth/callback and /auth/reset-password (testable in Node).
import { RESET_PASSWORD_PATH, parseAuthLink } from '../../contracts/account/index.ts';
import type { AccountPort, AuthLinkPort, AuthRedirect } from '../../contracts/account/index.ts';
import { destinationFor, isOnboarded, toAuthFailure, type AuthFailure } from './authMachine.ts';

export type CallbackOutcome =
  { kind: 'redirect'; to: AuthRedirect } | { kind: 'error'; failure: AuthFailure };

const NO_LINK: AuthFailure = {
  code: 'LINK_INVALID',
  message: 'No hemos encontrado ningún enlace. Ábrelo de nuevo desde tu correo.',
  retryable: false,
};

/** Validates a confirmation link and picks a safe destination. Recovery links go to reset. */
export async function resolveAuthCallback(
  params: Record<string, unknown>,
  deps: { links: AuthLinkPort; account: AccountPort },
): Promise<CallbackOutcome> {
  const link = parseAuthLink(params);
  if (link.kind === 'none') return { kind: 'error', failure: NO_LINK };
  try {
    const completed = await deps.links.completeAuthLink(link);
    if (completed.type === 'recovery') return { kind: 'redirect', to: RESET_PASSWORD_PATH };
    if (link.kind !== 'error' && link.next) return { kind: 'redirect', to: link.next };
    const session = await deps.account.getSession().catch(() => null);
    const profile = await deps.account.getProfile().catch(() => null);
    return { kind: 'redirect', to: destinationFor(isOnboarded(profile, session)) };
  } catch (error) {
    return { kind: 'error', failure: toAuthFailure(error) };
  }
}

export type ResetStage =
  { stage: 'request' } | { stage: 'set-password' } | { stage: 'error'; failure: AuthFailure };

/** Decides what /auth/reset-password shows: link → validate it; open session → form; else request. */
export async function resolveResetStage(
  params: Record<string, unknown>,
  links: AuthLinkPort,
): Promise<ResetStage> {
  const link = parseAuthLink(params);
  if (link.kind === 'none') {
    return links.hasRecoverySession() ? { stage: 'set-password' } : { stage: 'request' };
  }
  try {
    const completed = await links.completeAuthLink(link);
    if (completed.type !== 'recovery') {
      return {
        stage: 'error',
        failure: {
          code: 'LINK_INVALID',
          message: 'Este enlace no es de recuperación.',
          retryable: false,
        },
      };
    }
    return { stage: 'set-password' };
  } catch (error) {
    // A link already validated here (e.g. on re-render) still lets the user finish.
    if (links.hasRecoverySession()) return { stage: 'set-password' };
    return { stage: 'error', failure: toAuthFailure(error) };
  }
}

/** Client-side checks before calling Auth; the server validates again. */
export function checkNewPassword(password: string, confirm: string): AuthFailure | null {
  if (password !== confirm) {
    return {
      code: 'PASSWORD_MISMATCH',
      message: 'Las contraseñas no coinciden.',
      retryable: false,
    };
  }
  return null;
}

export type StartRoute = '/welcome' | '/today' | '/onboarding/style';

/** App entry: no session → welcome; session → Today or onboarding. Errors fall back to welcome. */
export async function resolveStartRoute(account: AccountPort): Promise<StartRoute> {
  try {
    const session = await account.getSession();
    if (!session) return '/welcome';
    const profile = await account.getProfile();
    return destinationFor(isOnboarded(profile, session));
  } catch {
    return '/welcome';
  }
}
