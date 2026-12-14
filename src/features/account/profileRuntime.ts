/**
 * Fixture vs live selection for ProfilePort. Screens call createProfileRuntime(...).profile
 * and never know which one they got, so swapping the mock for Supabase needs no UI change.
 * Auth runtime stays in runtime.ts (US-01.x).
 */
import type { SessionSource, ProfilePort } from '../../contracts/account/ports.ts';
import { createMockProfile } from './mock.ts';
import { createSupabaseProfile } from './profileApi.ts';

export type ProfileMode = 'fixture' | 'live';
export type ProfileRuntime = { mode: ProfileMode; profile: ProfilePort };

export function createProfileRuntime(
  env: Record<string, string | undefined>,
  session: SessionSource,
): ProfileRuntime {
  if (env.EXPO_PUBLIC_ACCOUNT_MODE !== 'live') {
    return { mode: 'fixture', profile: createMockProfile({ latencyMs: 300, session }) };
  }
  return {
    mode: 'live',
    profile: createSupabaseProfile({
      url: env.EXPO_PUBLIC_SUPABASE_URL ?? '',
      publishableKey: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      session,
    }),
  };
}
