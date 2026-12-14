// Supabase Edge entrypoint (US-12, #21/#22). The pure handler and providers are tested with Node.
// Mock by default: Clothsy (real credits) only with A_TRYON_PROVIDER=clothsy and a key.
import { createTryonHandler } from '../_shared/a-tryon-handler.mjs';
import { createClothsyProvider, createMockTryonProvider } from '../_shared/a-tryon-clothsy.mjs';

const live =
  Deno.env.get('A_TRYON_PROVIDER') === 'clothsy' && Boolean(Deno.env.get('A_CLOTHSY_API_KEY'));

const provider = live
  ? createClothsyProvider({
      apiKey: Deno.env.get('A_CLOTHSY_API_KEY'),
      baseUrl: Deno.env.get('A_CLOTHSY_BASE_URL') || undefined,
    })
  : createMockTryonProvider();

const number = (name: string, fallback: number) => {
  const value = Number(Deno.env.get(name));
  return Number.isInteger(value) && value >= 0 ? value : fallback;
};

Deno.serve(
  createTryonHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: Deno.env.get('SUPABASE_ANON_KEY'),
    serviceRoleKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    allowedOrigins: (Deno.env.get('A_ALLOWED_ORIGINS') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    provider,
    // Real credits: team-wide (hard max 90 in SQL) and per user.
    globalCap: number('A_TRYON_LIVE_LIMIT', 90),
    userCap: number('A_TRYON_USER_LIMIT', 10),
  }),
);
