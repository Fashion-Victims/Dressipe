import { CONSENT_VERSION, DEMO_USER } from '../../contracts/account/index.ts';
import type { CityRef, Failure, ProfileRef, Session } from '../../contracts/account/index.ts';

/** Pure data: no React Native imports, safe for `node --test`. */

export { DEMO_USER };

/** Same shape as the demo store session (demoAccount.ts, US-01.1). */
export const demoSession: Session = {
  userId: DEMO_USER,
  email: 'demo@dressipe.app',
  accessToken: 'fixture-token-demo-user-001',
  isDemo: true,
};

export const fixtureCities: CityRef[] = [
  { name: 'Barcelona', latitude: 41.3874, longitude: 2.1686, countryCode: 'ES' },
  { name: 'Roses', latitude: 42.2619, longitude: 3.1765, countryCode: 'ES' },
  { name: 'Girona', latitude: 41.9794, longitude: 2.8214, countryCode: 'ES' },
  { name: 'Madrid', latitude: 40.4168, longitude: -3.7038, countryCode: 'ES' },
  { name: 'Málaga', latitude: 36.7213, longitude: -4.4214, countryCode: 'ES' },
  // International cities so the offline demo works for any jury or team (live mode uses
  // Open-Meteo, which covers the whole world).
  { name: 'Copenhagen', latitude: 55.6761, longitude: 12.5683, countryCode: 'DK' },
  { name: 'London', latitude: 51.5072, longitude: -0.1276, countryCode: 'GB' },
  { name: 'Paris', latitude: 48.8566, longitude: 2.3522, countryCode: 'FR' },
  { name: 'Berlin', latitude: 52.52, longitude: 13.405, countryCode: 'DE' },
  { name: 'Amsterdam', latitude: 52.3676, longitude: 4.9041, countryCode: 'NL' },
  { name: 'Lisbon', latitude: 38.7223, longitude: -9.1393, countryCode: 'PT' },
  { name: 'Rome', latitude: 41.9028, longitude: 12.4964, countryCode: 'IT' },
  { name: 'Milan', latitude: 45.4642, longitude: 9.19, countryCode: 'IT' },
  { name: 'Stockholm', latitude: 59.3293, longitude: 18.0686, countryCode: 'SE' },
  { name: 'Dublin', latitude: 53.3498, longitude: -6.2603, countryCode: 'IE' },
  { name: 'Vienna', latitude: 48.2082, longitude: 16.3738, countryCode: 'AT' },
  { name: 'Warsaw', latitude: 52.2297, longitude: 21.0122, countryCode: 'PL' },
  { name: 'Athens', latitude: 37.9838, longitude: 23.7275, countryCode: 'GR' },
  { name: 'Istanbul', latitude: 41.0082, longitude: 28.9784, countryCode: 'TR' },
  { name: 'New York', latitude: 40.7128, longitude: -74.006, countryCode: 'US' },
  { name: 'Los Angeles', latitude: 34.0522, longitude: -118.2437, countryCode: 'US' },
  { name: 'Toronto', latitude: 43.6532, longitude: -79.3832, countryCode: 'CA' },
  { name: 'Mexico City', latitude: 19.4326, longitude: -99.1332, countryCode: 'MX' },
  { name: 'Bogotá', latitude: 4.711, longitude: -74.0721, countryCode: 'CO' },
  { name: 'Lima', latitude: -12.0464, longitude: -77.0428, countryCode: 'PE' },
  { name: 'Santiago', latitude: -33.4489, longitude: -70.6693, countryCode: 'CL' },
  { name: 'Buenos Aires', latitude: -34.6037, longitude: -58.3816, countryCode: 'AR' },
  { name: 'São Paulo', latitude: -23.5505, longitude: -46.6333, countryCode: 'BR' },
  { name: 'Cairo', latitude: 30.0444, longitude: 31.2357, countryCode: 'EG' },
  { name: 'Lagos', latitude: 6.5244, longitude: 3.3792, countryCode: 'NG' },
  { name: 'Nairobi', latitude: -1.2921, longitude: 36.8219, countryCode: 'KE' },
  { name: 'Cape Town', latitude: -33.9249, longitude: 18.4241, countryCode: 'ZA' },
  { name: 'Dubai', latitude: 25.2048, longitude: 55.2708, countryCode: 'AE' },
  { name: 'Mumbai', latitude: 19.076, longitude: 72.8777, countryCode: 'IN' },
  { name: 'Singapore', latitude: 1.3521, longitude: 103.8198, countryCode: 'SG' },
  { name: 'Tokyo', latitude: 35.6762, longitude: 139.6503, countryCode: 'JP' },
  { name: 'Seoul', latitude: 37.5665, longitude: 126.978, countryCode: 'KR' },
  { name: 'Sydney', latitude: -33.8688, longitude: 151.2093, countryCode: 'AU' },
  { name: 'Auckland', latitude: -36.8485, longitude: 174.7633, countryCode: 'NZ' },
];

export const demoConsent = {
  acceptedAt: '2026-12-09T10:00:00Z',
  version: CONSENT_VERSION,
  adultConfirmed: true,
};

export const DEMO_BODY_PHOTO_PATH = DEMO_USER + '/body-demo.png';

/** Success: complete onboarding (style, city, consent and body photo). */
export const completeProfile: ProfileRef = {
  id: 'demo-profile-001',
  userId: DEMO_USER,
  styleTags: ['casual', 'minimal'],
  favoriteColors: ['charcoal', 'sage'],
  city: fixtureCities[0],
  bodyPhotoPath: DEMO_BODY_PHOTO_PATH,
  consent: demoConsent,
  bodyPhotoAsset: { bucket: 'body-photos', path: DEMO_BODY_PHOTO_PATH },
  // Same name as C's demo greeting in «Hoy», so the offline demo reads as one person.
  displayName: 'Clara',
  avatarAsset: null,
};

/** Empty: a freshly registered user with nothing filled in yet. */
export const emptyProfile: ProfileRef = {
  id: 'demo-profile-001',
  userId: DEMO_USER,
  styleTags: [],
  favoriteColors: [],
  city: null,
  bodyPhotoPath: null,
  consent: null,
  bodyPhotoAsset: null,
  displayName: null,
  avatarAsset: null,
};

export const fixtureFailure: Failure = {
  code: 'UNAVAILABLE',
  message: 'No se ha podido cargar tu perfil. Inténtalo de nuevo.',
  retryable: true,
};

/** UI states every screen of block A must render: loading, empty, error and success. */
export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; error: Failure }
  | { status: 'success'; data: T };

export const profileStates: Record<AsyncState<ProfileRef>['status'], AsyncState<ProfileRef>> = {
  loading: { status: 'loading' },
  empty: { status: 'empty' },
  error: { status: 'error', error: fixtureFailure },
  success: { status: 'success', data: completeProfile },
};
