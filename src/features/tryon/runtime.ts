/** Fixture vs live selection for try-on. Screens only see TryonPort. */
import type { ProfilePort, SessionSource } from '../../contracts/account/ports.ts';
import type { TryonPort } from '../../contracts/tryon/ports.ts';
import { createSupabaseTryon } from './api.ts';
import { createFakeGarments, createFakeOutfits } from './doubles.ts';
import { createMockTryon } from './mock.ts';

export type TryonMode = 'fixture' | 'live';
export type TryonRuntime = { mode: TryonMode; tryon: TryonPort };

export function createTryonRuntime(
  env: Record<string, string | undefined>,
  profile: ProfilePort,
  session: SessionSource,
): TryonRuntime {
  if (env.EXPO_PUBLIC_TRYON_MODE !== 'live') {
    return {
      mode: 'fixture',
      tryon: createMockTryon({
        profile: () => profile.getProfile(),
        garments: createFakeGarments(),
        outfits: createFakeOutfits(),
      }),
    };
  }
  return {
    mode: 'live',
    tryon: createSupabaseTryon({
      url: env.EXPO_PUBLIC_SUPABASE_URL ?? '',
      publishableKey: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      session,
    }),
  };
}
