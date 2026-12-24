/**
 * Fixture vs live selection for ProfilePort. Screens call createProfileRuntime(...).profile
 * and never know which one they got, so swapping the mock for Supabase needs no UI change.
 * Auth runtime stays in runtime.ts (US-01.x).
 */
import type { AssetRef } from '../../contracts/account/index.ts';
import type { SessionSource, ProfilePort } from '../../contracts/account/ports.ts';
import { createSupabaseLookups } from '../tryon/lookups.ts';
import { demoSignUpName } from './demoAccount.ts';
import { createMockProfile, demoAvatarUri, demoBodyPhotoUri } from './mock.ts';
import { createSupabaseProfile } from './profileApi.ts';

export type ProfileMode = 'fixture' | 'live';
export type ProfileRuntime = {
  mode: ProfileMode;
  profile: ProfilePort;
  /** URI to show the private avatar: signed URL (1 h) in live, local picked file in the demo. */
  avatarUri(asset: AssetRef): Promise<string | undefined>;
  /** Same for the private body photo, shown only to its owner in the profile. */
  bodyPhotoUri(asset: AssetRef): Promise<string | undefined>;
};

export function createProfileRuntime(
  env: Record<string, string | undefined>,
  session: SessionSource,
): ProfileRuntime {
  if (env.EXPO_PUBLIC_ACCOUNT_MODE !== 'live') {
    return {
      mode: 'fixture',
      profile: createMockProfile({ latencyMs: 300, session, signUpName: demoSignUpName }),
      avatarUri: async (asset) => demoAvatarUri(asset.path),
      bodyPhotoUri: async (asset) => demoBodyPhotoUri(asset.path),
    };
  }
  const config = {
    url: env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    publishableKey: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
    session,
  };
  const lookups = createSupabaseLookups(config);
  return {
    mode: 'live',
    profile: createSupabaseProfile(config),
    avatarUri: (asset) => lookups.signedUrl(asset),
    bodyPhotoUri: (asset) => lookups.signedUrl(asset),
  };
}
