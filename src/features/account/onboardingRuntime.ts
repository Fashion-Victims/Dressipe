// US-02 (#13): services for the onboarding screens, chosen like runtime.ts does for auth.
// Fixture mode uses the kit's mock profile and geocoding double; live mode uses Supabase and
// C's public weather contract (searchCities), never C's internal modules.
import type { GeocodingPort } from '../../contracts/account/ports.ts';
import { createOpenMeteoGeocoding, publishGeocodingPort } from '../../lib/weather/index.ts';
import { createFakeGeocoding } from './doubles.ts';
import { createProfileRuntime, type ProfileRuntime } from './profileRuntime.ts';
import { getAccountRuntime } from './runtime.ts';

let profileRuntime: ProfileRuntime | undefined;
let geocoding: GeocodingPort | undefined;

export function getProfileRuntime(): ProfileRuntime {
  if (!profileRuntime) {
    // Expo only inlines EXPO_PUBLIC_* variables read by name.
    profileRuntime = createProfileRuntime(
      {
        EXPO_PUBLIC_ACCOUNT_MODE: process.env.EXPO_PUBLIC_ACCOUNT_MODE,
        EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      },
      () => getAccountRuntime().account.getSession(),
    );
  }
  return profileRuntime;
}

export function getGeocoding(): GeocodingPort {
  if (!geocoding) {
    geocoding =
      process.env.EXPO_PUBLIC_ACCOUNT_MODE === 'live'
        ? publishGeocodingPort(createOpenMeteoGeocoding())
        : createFakeGeocoding();
  }
  return geocoding;
}

/** Tests and harnesses can inject their own services. */
export function configureOnboardingRuntime(options: {
  profile?: ProfileRuntime;
  geocoding?: GeocodingPort;
}) {
  profileRuntime = options.profile;
  geocoding = options.geocoding;
}
