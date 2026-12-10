import type { Session } from '../../contracts/account/index.ts';

export type AuthFailure = { code: string; message: string; retryable: boolean };
export type AuthResult =
  | { kind: 'session'; session: Session; hasProfile: boolean }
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

export function destinationFor(hasProfile: boolean): '/today' | '/onboarding/style' {
  return hasProfile ? '/today' : '/onboarding/style';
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
