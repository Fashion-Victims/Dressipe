import assert from 'node:assert/strict';
import { createDomainHandler } from '../../../supabase/functions/_shared/d-handler.mjs';

// Node's global Buffer used to hide a failure in the deployed Edge runtime.
// Execute the actual request body and image parser in Deno, without global shims.
Deno.test('Edge parses authenticated JSON and image bytes without Node globals', async () => {
  const handler = createDomainHandler({
    url: 'https://project.supabase.co', publishableKey: 'public',
    fetcher: async () => Response.json({ id: 'alice' }),
  });
  const response = await handler(new Request('https://edge.example', {
    method: 'POST', headers: { Authorization: 'Bearer test-session' },
    body: JSON.stringify({ action: 'analyze', input: { image: {
      base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==',
      mimeType: 'image/png',
    } } }),
  }));
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'AI_NOT_CONFIGURED');
});
