// Supabase Edge entrypoint (US-03, #19). The pure handler and provider are tested with Node.
import { createBodyCheckHandler } from '../_shared/a-body-check-handler.mjs';
import { createBodyCheckProvider } from '../_shared/a-body-check-ai.mjs';

const ai = createBodyCheckProvider({
  apiKey: Deno.env.get('A_AI_API_KEY'),
  model: Deno.env.get('A_AI_MODEL') || 'gpt-4o-mini',
  baseUrl: Deno.env.get('A_AI_BASE_URL') || 'https://api.openai.com/v1',
});

Deno.serve(
  createBodyCheckHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: Deno.env.get('SUPABASE_ANON_KEY'),
    allowedOrigins: (Deno.env.get('A_ALLOWED_ORIGINS') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    ai,
  }),
);
