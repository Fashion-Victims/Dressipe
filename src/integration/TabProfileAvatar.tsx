// Avatar of the tab headers (Armario, Inspiración, Lookbook): A owns the profile, so the photo
// is resolved here in the integration layer and the screens only receive a ready-made element.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ProfileAvatarButton } from '@/ui';
import { getProfileRuntime } from '../features/account/onboardingRuntime.ts';
import { getAccountRuntime } from '../features/account/runtime.ts';
import { displayNameFor } from '../features/account/profileView.ts';

type Avatar = { name?: string; uri?: string };

async function loadAvatar(): Promise<Avatar> {
  const session = await getAccountRuntime().account.getSession();
  if (!session) return {};
  const runtime = getProfileRuntime();
  const profile = await runtime.profile.getProfile();
  const uri = profile.avatarAsset
    ? await runtime.avatarUri(profile.avatarAsset).catch(() => undefined)
    : undefined;
  return { name: displayNameFor(profile, session.email), ...(uri ? { uri } : {}) };
}

export function TabProfileAvatar() {
  const [avatar, setAvatar] = useState<Avatar>({});
  // Reload on focus: a new photo or name chosen in the profile shows up when coming back.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadAvatar()
        .then((value) => {
          if (active) setAvatar(value);
        })
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );
  return (
    <ProfileAvatarButton name={avatar.name} uri={avatar.uri} onPress={() => router.push('/profile')} />
  );
}
