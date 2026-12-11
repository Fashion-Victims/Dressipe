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
