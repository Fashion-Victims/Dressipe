import type { AccountPort } from '../../contracts/account/index.ts';
import { createDemoAccountStore } from './demoAccount.ts';

export type AccountMode = 'fixture' | 'live';
export type AccountRuntime = { mode: AccountMode; account: AccountPort };

const demo: AccountRuntime = { mode: 'fixture', account: createDemoAccountStore() };
let configured: AccountRuntime | undefined;

/** Supabase auth (#11) can inject a real runtime; the fixture store is the default. */
export function configureAccountRuntime(runtime?: AccountRuntime) {
  configured = runtime;
}

export function getAccountRuntime(): AccountRuntime {
  return configured ?? demo;
}
