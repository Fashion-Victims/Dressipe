import { hasValidConsent } from '../../contracts/account/index.ts';
import type { ProfileRef, Session } from '../../contracts/account/index.ts';

export type AuthFailure = { code: string; message: string; retryable: boolean };
export type AuthResult =
  | { kind: 'session'; session: Session; onboarded: boolean }
  | { kind: 'confirmation'; email: string };

export type AuthStatus = 'idle' | 'submitting' | 'success' | 'error';

export type AuthState = {
  status: AuthStatus;
  error?: AuthFailure;
  result?: AuthResult;
};

export type AuthAction =
  | { type: 'submitting' }
  | { type: 'success'; result: AuthResult }
  | { type: 'error'; error: AuthFailure }
  | { type: 'reset' };

export const initialAuthState: AuthState = { status: 'idle' };

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'submitting':
      return { status: 'submitting' };
    case 'success':
      return { status: 'success', result: action.result };
    case 'error':
      return { status: 'error', error: action.error };
    case 'reset':
      return initialAuthState;
    default:
      return state;
  }
}

/**
 * Onboarding is finished once step 3 saved a valid 18+ consent. Having a profile row is not
 * enough: in Supabase the on_auth_user_created trigger creates an empty one at sign-up.
 * The demo account is read-only, so it always goes straight to the app.
 */
export function isOnboarded(
  profile: Pick<ProfileRef, 'consent'> | null | undefined,
  session?: Pick<Session, 'isDemo'> | null,
): boolean {
  return Boolean(session?.isDemo) || hasValidConsent(profile?.consent);
}

export function destinationFor(onboarded: boolean): '/today' | '/onboarding/style' {
  return onboarded ? '/today' : '/onboarding/style';
}

export function toAuthFailure(error: unknown): AuthFailure {
  if (error && typeof error === 'object' && 'code' in error && 'message' in error) {
    const candidate = error as { code: unknown; message: unknown; retryable?: unknown };
    if (typeof candidate.code === 'string' && typeof candidate.message === 'string') {
      return {
        code: candidate.code,
        message: candidate.message,
        retryable: candidate.retryable === true,
      };
    }
  }
  return {
    code: 'UNAVAILABLE',
    message: 'No hemos podido completar la operación. Inténtalo de nuevo.',
    retryable: true,
  };
}
