// Supabase Edge entrypoint (US-12, #21/#22). The pure handler and providers are tested with Node.
// Mock by default: Clothsy (real credits) only with A_TRYON_PROVIDER=clothsy and a key.
import { createTryonHandler } from '../_shared/a-tryon-handler.mjs';
import { createClothsyProvider, createMockTryonProvider } from '../_shared/a-tryon-clothsy.mjs';
import { createGarmentLocator } from '../_shared/a-tryon-locate-ai.mjs';

const live =
  Deno.env.get('A_TRYON_PROVIDER') === 'clothsy' && Boolean(Deno.env.get('A_CLOTHSY_API_KEY'));

const provider = live
  ? createClothsyProvider({
      apiKey: Deno.env.get('A_CLOTHSY_API_KEY'),
      baseUrl: Deno.env.get('A_CLOTHSY_BASE_URL') || undefined,
    })
  : createMockTryonProvider();

// #90: same vision secrets as check-body-photo. Without A_AI_API_KEY there is no locator and the
// app keeps the approximate dot per category.
const locator = createGarmentLocator({
  apiKey: Deno.env.get('A_AI_API_KEY'),
  model: Deno.env.get('A_AI_MODEL') || undefined,
  baseUrl: Deno.env.get('A_AI_BASE_URL') || undefined,
});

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
    locator,
    // Real credits: team-wide (hard max 90 in SQL) and per user.
    globalCap: number('A_TRYON_LIVE_LIMIT', 90),
    userCap: number('A_TRYON_USER_LIMIT', 10),
  }),
);
