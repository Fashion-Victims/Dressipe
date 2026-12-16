// Supabase Edge entrypoint. The pure handler and provider are tested with Node and injected fakes.
import { createOpenMeteoWeather } from '../../../src/lib/weather/openMeteo.ts';
import { createSuggestAiProvider } from '../_shared/c-suggest-ai.mjs';
import { createSuggestOutfitsHandler } from '../_shared/c-suggest-handler.mjs';

function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const ai = createSuggestAiProvider({
  apiKey: Deno.env.get('C_AI_API_KEY'),
  model: Deno.env.get('C_AI_MODEL') || 'gpt-4o-mini',
  baseUrl: Deno.env.get('C_AI_BASE_URL') || 'https://api.openai.com/v1',
  timeoutMs: positiveNumber(Deno.env.get('C_AI_TIMEOUT_MS'), 8000),
});

Deno.serve(
  createSuggestOutfitsHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: Deno.env.get('SUPABASE_ANON_KEY'),
    allowedOrigins: (Deno.env.get('C_ALLOWED_ORIGINS') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    ai,
    weather: createOpenMeteoWeather(),
    aiTimeoutMs: positiveNumber(Deno.env.get('C_AI_TOTAL_TIMEOUT_MS'), 9000),
  }),
);
