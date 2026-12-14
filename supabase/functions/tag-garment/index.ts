// Supabase Edge entrypoint. The pure handler and provider are tested with Node and injected fakes.
import { createTagHandler } from '../_shared/b-tag-handler.mjs';
import { createVisionProvider } from '../_shared/b-tag-ai.mjs';

const ai = createVisionProvider({
  apiKey: Deno.env.get('B_AI_API_KEY'),
  model: Deno.env.get('B_AI_MODEL') || 'gpt-4o-mini',
  baseUrl: Deno.env.get('B_AI_BASE_URL') || 'https://api.openai.com/v1',
});

Deno.serve(
  createTagHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: Deno.env.get('SUPABASE_ANON_KEY'),
    allowedOrigins: (Deno.env.get('B_ALLOWED_ORIGINS') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    ai,
  }),
);
