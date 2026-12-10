// Supabase Edge entrypoint. The pure handler/provider are tested in Node with injected fakes.
import { createAnalyzePinHandler } from '../_shared/b-analyze-pin-handler.mjs';
import { createAnalyzePinProvider } from '../_shared/b-analyze-pin-ai.mjs';

const ai = createAnalyzePinProvider({
  apiKey: Deno.env.get('B_AI_API_KEY'),
  model: Deno.env.get('B_AI_MODEL') || 'gpt-4o-mini',
  baseUrl: Deno.env.get('B_AI_BASE_URL') || 'https://api.openai.com/v1',
});

Deno.serve(
  createAnalyzePinHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: Deno.env.get('SUPABASE_ANON_KEY'),
    allowedOrigins: (Deno.env.get('B_ALLOWED_ORIGINS') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    ai,
  }),
);
