import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDomainHandler } from '../../supabase/functions/_shared/d-handler.mjs';

const png = readFileSync(new URL('../../assets/domain-d/top.png', import.meta.url));
const pieces = [{ category: 'top', colors: ['blanco'], description: 'Camiseta' }];
const call = (handler, action, input) => handler(new Request('https://edge.example', {
  method: 'POST', headers: { Authorization: 'Bearer alice-session' }, body: JSON.stringify({ action, input }),
}));
const response = (value, status = 200) => new Response(JSON.stringify(value), { status });

test('analysis uploads owned private image and persists the validated vision result', async () => {
  const calls = [];
  const handler = createDomainHandler({
    url: 'https://project.supabase.co', publishableKey: 'public',
    ai: { async analyze(image) { assert.deepEqual(image.bytes, png); return pieces; } },
    fetcher: async (url, init) => {
      calls.push({ url, init }); assert.equal(init.headers.Authorization, 'Bearer alice-session');
      if (url.endsWith('/auth/v1/user')) return response({ id: 'alice' });
      if (url.includes('/storage/v1/object/')) {
        assert.match(url, /inspiration-images\/alice\/[^/]+\.png$/);
        assert.deepEqual(init.body, png); return response({ Key: 'saved' });
      }
      const row = JSON.parse(init.body);
      assert.equal(row.user_id, 'alice'); assert.deepEqual(row.pieces, pieces);
      return response([{ ...row, id: 'inspiration-1', created_at: '2026-12-09T12:00:00Z' }]);
    },
  });
  const result = await (await call(handler, 'analyze', { userId: 'bob', image: { base64: png.toString('base64'), mimeType: 'image/png' } })).json();
  assert.equal(result.ok, true); assert.equal(result.data.userId, 'alice'); assert.equal(result.data.mode, 'real');
  assert.equal(calls.length, 3);
});

test('failed inspiration persistence removes the uploaded object and returns a retryable failure', async () => {
  let uploaded; let removed;
  const handler = createDomainHandler({
    url: 'https://project.supabase.co', publishableKey: 'public', ai: { async analyze() { return pieces; } },
    fetcher: async (url, init) => {
      if (url.endsWith('/auth/v1/user')) return response({ id: 'alice' });
      if (url.includes('/rest/v1/')) return response({ message: 'database unavailable' }, 503);
      if (init.method === 'DELETE') { removed = JSON.parse(init.body).prefixes[0]; return response({}); }
      uploaded = url.split('/inspiration-images/')[1]; return response({});
    },
  });
  const result = await (await call(handler, 'analyze', { image: { base64: png.toString('base64'), mimeType: 'image/png' } })).json();
  assert.equal(result.ok, false); assert.equal(result.error.retryable, true); assert.equal(removed, uploaded);
});

test('save transports the public request to the atomic RPC and preserves typed conflicts', async () => {
  let conflict = false;
  const handler = createDomainHandler({
    url: 'https://project.supabase.co', publishableKey: 'public',
    fetcher: async (url, init) => {
      if (url.endsWith('/auth/v1/user')) return response({ id: 'alice' });
      assert.ok(url.endsWith('/rest/v1/rpc/d_save_look'));
      const p = JSON.parse(init.body); assert.equal(p.p_key, 'once'); assert.equal(p.p_outfit_id, null);
      if (conflict) return response({ message: 'IDEMPOTENCY_CONFLICT' }, 400);
      return response({ id: 'look-1', user_id: 'alice', name: p.p_name, garment_ids: p.p_garment_ids, assets: p.p_assets, idempotency_key: p.p_key, created_at: '2026-12-09T12:00:00Z' });
    },
  });
  const request = { name: 'Sábado', garmentIds: ['top'], assets: [{ bucket: 'garment-images', path: 'alice/top.png' }], idempotencyKey: 'once' };
  const saved = await (await call(handler, 'save', request)).json();
  assert.equal(saved.data.id, 'look-1'); assert.deepEqual(saved.data.imagePaths, ['alice/top.png']);
  conflict = true;
  assert.equal((await (await call(handler, 'save', request)).json()).error.code, 'IDEMPOTENCY_CONFLICT');
});

test('malformed JSON and spoofed image bytes are nonretryable input errors', async () => {
  const handler = createDomainHandler({ url: 'https://project.supabase.co', publishableKey: 'public', fetcher: async () => response({ id: 'alice' }) });
  const malformed = await handler(new Request('https://edge.example', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: 'invalid' }));
  assert.equal(malformed.status, 400); assert.equal((await malformed.json()).error.retryable, false);
  const spoofed = await call(handler, 'analyze', { image: { base64: Buffer.from('not an image').toString('base64'), mimeType: 'image/png' } });
  assert.equal((await spoofed.json()).error.code, 'INVALID_IMAGE');
});
