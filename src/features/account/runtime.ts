import type { AccountPort, Credentials } from '../../contracts/account/index.ts';
import { LIVE_DEMO_CREDENTIALS, createSupabaseAccount } from './api.ts';
import { DEMO_EMAIL, DEMO_PASSWORD, createDemoAccountStore } from './demoAccount.ts';
import { asyncSessionStore } from './sessionStore.ts';

export type AccountMode = 'fixture' | 'live';
export type AccountRuntime = { mode: AccountMode; account: AccountPort };

const demo: AccountRuntime = { mode: 'fixture', account: createDemoAccountStore() };
let configured: AccountRuntime | undefined;
let live: AccountRuntime | undefined;

/** Supabase auth can inject a real runtime; the fixture store is the default. */
export function configureAccountRuntime(runtime?: AccountRuntime) {
  configured = runtime;
  live = undefined;
}

/** Live demo account: the seeded one unless the hosted project sets its own read-only demo. */
function liveDemoCredentials(): Credentials {
  const email = process.env.EXPO_PUBLIC_DEMO_EMAIL;
  const password = process.env.EXPO_PUBLIC_DEMO_PASSWORD;
  return email && password ? { email, password } : LIVE_DEMO_CREDENTIALS;
}

/** Credentials shown as a hint in the sign-in form, matching the active runtime. */
export function demoCredentials(): Credentials {
  return getAccountRuntime().mode === 'live'
    ? liveDemoCredentials()
    : { email: DEMO_EMAIL, password: DEMO_PASSWORD };
}

export function getAccountRuntime(): AccountRuntime {
  if (configured) return configured;
  if (process.env.EXPO_PUBLIC_ACCOUNT_MODE !== 'live') return demo;
  if (!live) {
    live = {
      mode: 'live',
      account: createSupabaseAccount({
        url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
        publishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
        sessionStore: asyncSessionStore,
        demoCredentials: liveDemoCredentials(),
      }),
    };
  }
  return live;
}
