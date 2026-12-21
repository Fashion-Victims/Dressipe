import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  AccountError,
  toFailure,
  type Failure,
  type ProfileRef,
  type Session,
} from '../../contracts/account/index.ts';
import { pickAvatar, prepareAvatar } from './avatarImage.ts';
import type { PhotoSource } from './bodyPhotoImage.ts';
import { getProfileRuntime } from './onboardingRuntime.ts';
import { getAccountRuntime } from './runtime.ts';

type ProfileState =
  | { status: 'loading' }
  | { status: 'error'; error: Failure }
  | { status: 'ready'; session: Session; profile: ProfileRef };

export function useProfileScreen() {
  const [state, setState] = useState<ProfileState>({ status: 'loading' });
  const [busy, setBusy] = useState<'logout' | 'delete' | 'name' | 'avatar' | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | undefined>();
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

  // Private picture: signed URL (live) or local file (demo). Falls back to initials on error.
  const avatarPath = state.status === 'ready' ? state.profile.avatarAsset?.path : undefined;
  const avatarAsset = state.status === 'ready' ? state.profile.avatarAsset : undefined;
  useEffect(() => {
    let active = true;
    const resolve = avatarAsset
      ? getProfileRuntime()
          .avatarUri(avatarAsset)
          .catch(() => undefined)
      : Promise.resolve(undefined);
    void resolve.then((uri) => {
      if (active) setAvatarUri(uri);
    });
    return () => {
      active = false;
    };
    // The path identifies the picture; the object is recreated on every profile change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatarPath]);

  const replaceProfile = useCallback((profile: ProfileRef) => {
    setState((current) => (current.status === 'ready' ? { ...current, profile } : current));
  }, []);

  /** Returns true when saved, so the screen can close the edit field. */
  const rename = useCallback(
    async (name: string) => {
      setBusy('name');
      setActionError(null);
      try {
        replaceProfile(await getProfileRuntime().profile.updateProfile({ displayName: name }));
        return true;
      } catch (error) {
        setActionError(toFailure(error).message);
        return false;
      } finally {
        setBusy(null);
      }
    },
    [replaceProfile],
  );

  const changeAvatar = useCallback(
    async (source: PhotoSource) => {
      setActionError(null);
      try {
        const picked = await pickAvatar(source);
        if (!picked) return; // cancelled
        setBusy('avatar');
        const upload = await prepareAvatar(picked);
        replaceProfile(await getProfileRuntime().profile.uploadAvatar(upload));
      } catch (error) {
        setActionError(toFailure(error).message);
      } finally {
        setBusy(null);
      }
    },
    [replaceProfile],
  );

  const removeAvatar = useCallback(async () => {
    setBusy('avatar');
    setActionError(null);
    try {
      replaceProfile(await getProfileRuntime().profile.deleteAvatar());
    } catch (error) {
      setActionError(toFailure(error).message);
    } finally {
      setBusy(null);
    }
  }, [replaceProfile]);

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

  return {
    ...state,
    busy,
    actionError,
    avatarUri,
    retry: load,
    logout,
    remove,
    rename,
    changeAvatar,
    removeAvatar,
  };
}
