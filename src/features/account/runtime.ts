import type { AccountPort } from '../../contracts/account/index.ts';
import { createSupabaseAccount } from './api.ts';
import { createDemoAccountStore } from './demoAccount.ts';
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
      }),
    };
  }
  return live;
}
