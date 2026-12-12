// Supabase Edge entrypoint (US-16.2, #72). The pure handler is tested with injected fakes.
import { createDeleteAccountHandler } from '../_shared/a-delete-account-handler.mjs';

Deno.serve(
  createDeleteAccountHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: Deno.env.get('SUPABASE_ANON_KEY'),
    serviceRoleKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    allowedOrigins: (Deno.env.get('A_ALLOWED_ORIGINS') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  }),
);
