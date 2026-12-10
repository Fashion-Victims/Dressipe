/**
 * Chooses fixture vs live implementation. Screens call getAccountRuntime().account
 * and never know which one they got, so swapping the mock for Supabase needs no UI change.
 */
import type { Session } from '../../contracts/account/index.ts';
import type { AccountPort, SessionListener } from '../../contracts/account/ports.ts';
import { createSupabaseAccount } from './api.ts';
import { createMockAccount } from './mock.ts';

export type AccountMode = 'fixture' | 'live';
export type AccountRuntime = { mode: AccountMode; account: AccountPort };

const listeners = new Set<SessionListener>();
let runtime: AccountRuntime | undefined;

function broadcast(session: Session | null) {
  for (const listener of listeners) listener(session);
}

/** Other domains subscribe to receive the verified session (e.g. B's configureWardrobeSession). */
export function onSessionChange(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function createAccountRuntime(env: Record<string, string | undefined>): AccountRuntime {
  if (env.EXPO_PUBLIC_ACCOUNT_MODE !== 'live') {
    return {
      mode: 'fixture',
      account: createMockAccount({ latencyMs: 300, onSession: broadcast }),
    };
  }
  return {
    mode: 'live',
    account: createSupabaseAccount({
      url: env.EXPO_PUBLIC_SUPABASE_URL ?? '',
      publishableKey: env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      onSession: broadcast,
    }),
  };
}

export function getAccountRuntime(): AccountRuntime {
  if (!runtime) {
    runtime = createAccountRuntime({
      EXPO_PUBLIC_ACCOUNT_MODE: process.env.EXPO_PUBLIC_ACCOUNT_MODE,
      EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    });
  }
  return runtime;
}
