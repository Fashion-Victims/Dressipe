import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  AccountError,
  toFailure,
  type Failure,
  type ProfileRef,
  type Session,
} from '../../contracts/account/index.ts';
import { getProfileRuntime } from './onboardingRuntime.ts';
import { getAccountRuntime } from './runtime.ts';

type ProfileState =
  | { status: 'loading' }
  | { status: 'error'; error: Failure }
  | { status: 'ready'; session: Session; profile: ProfileRef };

export function useProfileScreen() {
  const [state, setState] = useState<ProfileState>({ status: 'loading' });
  const [busy, setBusy] = useState<'logout' | 'delete' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    setActionError(null);
    try {
      const session = await getAccountRuntime().account.getSession();
      if (!session) {
        throw new AccountError('AUTH_REQUIRED', 'Inicia sesión para ver tu perfil.');
      }
      const profile = await getProfileRuntime().profile.getProfile();
      setState({ status: 'ready', session, profile });
    } catch (error) {
      setState({ status: 'error', error: toFailure(error) });
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const logout = useCallback(async () => {
    setBusy('logout');
    setActionError(null);
    try {
      await getAccountRuntime().account.signOut();
      router.replace('/welcome');
    } catch (error) {
      setActionError(toFailure(error).message);
    } finally {
      setBusy(null);
    }
  }, [router]);

  const remove = useCallback(async () => {
    setBusy('delete');
    setActionError(null);
    try {
      await getProfileRuntime().profile.deleteAccount();
      await getAccountRuntime().account.signOut();
      router.replace('/welcome');
    } catch (error) {
      setActionError(toFailure(error).message);
    } finally {
      setBusy(null);
    }
  }, [router]);

  return { ...state, busy, actionError, retry: load, logout, remove };
}
