// Supabase Edge entrypoint; pure handlers are tested in Node with injected providers.
import { createDomainHandler } from '../_shared/d-handler.mjs';
import { createAIProvider } from '../_shared/d-ai.mjs';

const ai = createAIProvider({
  apiKey: Deno.env.get('D_AI_API_KEY'),
  model: Deno.env.get('D_AI_MODEL'),
  baseUrl: Deno.env.get('D_AI_BASE_URL') || 'https://api.openai.com/v1',
});
Deno.serve(createDomainHandler({
  url: Deno.env.get('SUPABASE_URL'),
  publishableKey: Deno.env.get('SUPABASE_ANON_KEY'),
  allowedOrigins: (Deno.env.get('D_ALLOWED_ORIGINS') || '').split(',').map((x) => x.trim()).filter(Boolean),
  ai,
}));
