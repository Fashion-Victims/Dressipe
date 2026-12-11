import { useCallback, useReducer } from 'react';
import type { Credentials } from '../../contracts/account/index.ts';
import {
  authReducer,
  initialAuthState,
  isOnboarded,
  toAuthFailure,
  type AuthResult,
} from './authMachine.ts';
import { getAccountRuntime } from './runtime.ts';

export type AuthMode = 'signIn' | 'signUp';

export function useAuth() {
  const [state, dispatch] = useReducer(authReducer, initialAuthState);

  const complete = useCallback(async (mode: AuthMode, credentials: Credentials) => {
    dispatch({ type: 'submitting' });
    try {
      const runtime = getAccountRuntime();
      let result: AuthResult;
      if (mode === 'signIn') {
        const session = await runtime.account.signIn(credentials);
        const profile = await runtime.account.getProfile();
        result = { kind: 'session', session, onboarded: isOnboarded(profile, session) };
      } else {
        const outcome = await runtime.account.signUp(credentials);
        if (outcome.status === 'confirmation_required') {
          result = { kind: 'confirmation', email: outcome.email };
        } else {
          const profile = await runtime.account.getProfile();
          result = {
            kind: 'session',
            session: outcome.session,
            onboarded: isOnboarded(profile, outcome.session),
          };
        }
      }
      dispatch({ type: 'success', result });
      return result;
    } catch (error) {
      dispatch({ type: 'error', error: toAuthFailure(error) });
      return null;
    }
  }, []);

  const demoLogin = useCallback(async () => {
    dispatch({ type: 'submitting' });
    try {
      const runtime = getAccountRuntime();
      const session = await runtime.account.signInDemo();
      const profile = await runtime.account.getProfile();
      const result: AuthResult = {
        kind: 'session',
        session,
        onboarded: isOnboarded(profile, session),
      };
      dispatch({ type: 'success', result });
      return result;
    } catch (error) {
      dispatch({ type: 'error', error: toAuthFailure(error) });
      return null;
    }
  }, []);

  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  return { ...state, submit: complete, demoLogin, reset };
}
