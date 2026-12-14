// US-01.3 (#12): picks the fixture or Supabase link adapter, like runtime.ts does for AccountPort.
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import {
  AUTH_CALLBACK_PATH,
  RESET_PASSWORD_PATH,
  type AuthLinkPort,
} from '../../contracts/account/index.ts';
import { createSupabaseAuthLinks, type AuthRedirectUrls } from './authLinksApi.ts';
import { createDemoAuthLinks, type DemoAuthLinks } from './authLinksDemo.ts';
import { asyncSessionStore } from './sessionStore.ts';

export type AuthLinksRuntime =
  { mode: 'fixture'; links: DemoAuthLinks } | { mode: 'live'; links: AuthLinkPort };

let current: AuthLinksRuntime | undefined;

/** Web: same origin; native: dressipe://auth/... (Expo Go adds its own prefix). */
export function authRedirectUrls(): AuthRedirectUrls {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return {
      callback: window.location.origin + AUTH_CALLBACK_PATH,
      resetPassword: window.location.origin + RESET_PASSWORD_PATH,
    };
  }
  return {
    callback: Linking.createURL(AUTH_CALLBACK_PATH),
    resetPassword: Linking.createURL(RESET_PASSWORD_PATH),
  };
}

export function configureAuthLinksRuntime(runtime?: AuthLinksRuntime) {
  current = runtime;
}

export function getAuthLinksRuntime(): AuthLinksRuntime {
  if (current) return current;
  current =
    process.env.EXPO_PUBLIC_ACCOUNT_MODE === 'live'
      ? {
          mode: 'live',
          links: createSupabaseAuthLinks({
            url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
            publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
            sessionStore: asyncSessionStore,
            redirectTo: authRedirectUrls(),
          }),
        }
      : { mode: 'fixture', links: createDemoAuthLinks() };
  return current;
}
