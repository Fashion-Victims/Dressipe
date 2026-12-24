import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  AccountError,
  toFailure,
  type AssetRef,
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

/** URI of a private photo. Never returns the previous photo while a new one is resolved. */
function usePrivatePhoto(kind: 'avatar' | 'body', asset: AssetRef | null | undefined) {
  const [resolved, setResolved] = useState<{ path: string; uri?: string }>();
  const path = asset?.path;
  useEffect(() => {
    if (!asset) return;
    let active = true;
    const runtime = getProfileRuntime();
    (kind === 'avatar' ? runtime.avatarUri(asset) : runtime.bodyPhotoUri(asset))
      .catch(() => undefined)
      .then((uri) => {
        if (active) setResolved({ path: asset.path, uri });
      });
    return () => {
      active = false;
    };
    // The path identifies the picture; the object is recreated on every profile change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, path]);
  return path && resolved?.path === path ? resolved.uri : undefined;
}

export function useProfileScreen() {
  const [state, setState] = useState<ProfileState>({ status: 'loading' });
  const [busy, setBusy] = useState<'logout' | 'delete' | 'name' | 'avatar' | null>(null);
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

  // First visit: full load. Coming back (e.g. from changing the body photo): quiet refresh.
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.resolve().then(async () => {
        if (!active) return;
        if (!visited.current) {
          visited.current = true;
          await load();
          return;
        }
        const profile = await getProfileRuntime()
          .profile.getProfile()
          .catch(() => null); // keep what is on screen
        if (active && profile) {
          setState((current) => (current.status === 'ready' ? { ...current, profile } : current));
        }
      });
      return () => {
        active = false;
      };
    }, [load]),
  );

  // Private pictures: signed URL (live) or local file (demo). Initials/icon on error.
  const profile = state.status === 'ready' ? state.profile : undefined;
  const avatarUri = usePrivatePhoto('avatar', profile?.avatarAsset);
  const bodyPhotoUri = usePrivatePhoto('body', profile?.bodyPhotoAsset);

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
    bodyPhotoUri,
    retry: load,
    logout,
    remove,
    rename,
    changeAvatar,
    removeAvatar,
  };
}
