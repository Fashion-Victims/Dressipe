import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAnalyzePinClient } from '../../src/contracts/lookbook/analyzePinClient.ts';
import { MAX_ANALYZE_PIN_BODY_BYTES, FIXTURE_LOOK_PIECES, parseLookPieces } from '../../src/contracts/lookbook/analyzePin.ts';
import { createAnalyzePinHandler } from '../../supabase/functions/_shared/d-analyze-pin-handler.mjs';
import { createAnalyzePinProvider } from '../../supabase/functions/_shared/d-analyze-pin-ai.mjs';
import { resolvePinImage, validatePinImage } from '../../supabase/functions/_shared/d-analyze-pin-image.mjs';
import { fetchPublicResource } from '../../supabase/functions/_shared/d-safe-url.mjs';
import { createAIProvider } from '../../supabase/functions/_shared/d-ai.mjs';
import { createDomainHandler } from '../../supabase/functions/_shared/d-handler.mjs';

const png = readFileSync(new URL('../../assets/domain-d/top.png', import.meta.url));
const input = { image: { base64: png.toString('base64'), mimeType: 'image/png' } };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const request = (body, headers = {}) => new Request('https://edge.example/analyze-pin', {
  method: 'POST', headers: { authorization: 'Bearer user-session', 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});
const base = { url: 'https://project.supabase.co', publishableKey: 'public-key' };
const makeHandler = (overrides = {}) => createAnalyzePinHandler({
  ...base, fetcher: async () => json({ id: 'alice' }),
  ai: { analyze: async () => FIXTURE_LOOK_PIECES }, ...overrides,
});
const makeClient = (handler) => createAnalyzePinClient({
  ...base, session: { accessToken: 'user-session' }, fetcher: (url, init) => handler(new Request(url, init)),
});
const providerReply = (pieces = FIXTURE_LOOK_PIECES) => json({ choices: [{ message: { content: JSON.stringify({ pieces }) } }] });

test('typed client → authenticated handler → vision provider preserves the public pieces contract', async () => {
  let upstream;
  const provider = createAnalyzePinProvider({ apiKey: 'server-only-key', model: 'test-vision', fetcher: async (url, init) => {
    upstream = { url, headers: init.headers, body: JSON.parse(init.body) }; return providerReply();
  } });
  const handler = makeHandler({ ai: provider });
  assert.deepEqual(await makeClient(handler).analyze(input), FIXTURE_LOOK_PIECES);
  assert.equal(upstream.headers.Authorization, 'Bearer server-only-key');
  assert.equal(upstream.body.model, 'test-vision');
  assert.equal(upstream.body.messages[1].content[1].image_url.url, 'data:image/png;base64,' + input.image.base64);
  assert.doesNotMatch(JSON.stringify(upstream.body), /user-session|alice/);
});

test('fake image bytes, MIME spoofing and noncanonical base64 cannot call vision', async () => {
  let calls = 0;
  const client = makeClient(makeHandler({ ai: { analyze: async () => { calls++; return FIXTURE_LOOK_PIECES; } } }));
  for (const image of [
    { base64: Buffer.from('not an image').toString('base64'), mimeType: 'image/png' },
    { ...input.image, mimeType: 'image/jpeg' },
    { base64: 'data:image/png;base64,' + input.image.base64, mimeType: 'image/png' },
    { base64: 'Zh==', mimeType: 'image/png' },
    { base64: '!!!!', mimeType: 'image/png' },
  ]) await assert.rejects(client.analyze({ image }), error => error.code === 'INVALID_IMAGE' && !error.retryable);
  assert.equal(calls, 0);
});

test('WebP container signature is supported and mismatched or truncated containers are rejected', () => {
  const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
  assert.equal(validatePinImage({ base64: webp.toString('base64'), mimeType: 'image/webp' }).mimeType, 'image/webp');
  assert.throws(() => validatePinImage({ base64: webp.subarray(0, 20).toString('base64'), mimeType: 'image/webp' }), { code: 'INVALID_IMAGE' });
});

test('body limits apply to streaming uploads with missing or misleading Content-Length', async () => {
  for (const declared of [undefined, '1']) {
    let cancelled = false; let calls = 0;
    const body = new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(MAX_ANALYZE_PIN_BODY_BYTES)); controller.enqueue(new Uint8Array(1)); },
      cancel() { cancelled = true; },
    });
    const headers = { authorization: 'Bearer user-session', 'content-type': 'application/json' };
    if (declared) headers['content-length'] = declared;
    const handler = makeHandler({ ai: { analyze: async () => { calls++; return []; } } });
    const response = await handler(new Request('https://edge.example', { method: 'POST', headers, body, duplex: 'half' }));
    assert.equal(response.status, 413); assert.equal((await response.json()).error.code, 'IMAGE_TOO_LARGE');
    assert.equal(cancelled, true); assert.equal(calls, 0);
  }
});

test('an HTTP 200 without a verified user identity cannot bypass authentication', async () => {
  let calls = 0;
  for (const user of [{}, { id: '' }, null]) {
    const response = await makeHandler({ fetcher: async () => json(user), ai: { analyze: async () => { calls++; return []; } } })(request(input));
    assert.equal(response.status, 401);
  }
  const client = makeClient(makeHandler({ fetcher: async () => json({}, 503) }));
  await assert.rejects(client.analyze(input), error => error.code === 'SERVICE_UNAVAILABLE' && error.retryable);
  assert.equal(calls, 0);
});

test('a malicious URL cannot delegate a private or redirected address to the AI provider', async () => {
  let calls = 0;
  const transports = [
    { resolve: async () => [{ address: '10.0.0.1', family: 4 }], transport: async () => { throw Error('Must not fetch private IP'); } },
    { resolve: async () => [{ address: '8.8.8.8', family: 4 }], transport: async () => ({ status: 302, headers: { location: 'https://169.254.169.254/latest' }, bytes: Buffer.alloc(0) }) },
  ];
  for (const network of transports) {
    const client = makeClient(makeHandler({
      resolveImage: value => resolvePinImage(value, (url, options) => fetchPublicResource(url, { ...options, ...network })),
      ai: { analyze: async () => { calls++; return []; } },
    }));
    await assert.rejects(client.analyze({ url: 'https://images.example.com/photo.png' }), error => error.code === 'FORBIDDEN_URL');
  }
  assert.equal(calls, 0);
});

test('public image URLs are downloaded with the size bound and vision receives only bytes', async () => {
  let received;
  const client = makeClient(makeHandler({
    resolveImage: value => resolvePinImage(value, async (url, options) => {
      assert.equal(url, 'https://images.example.com/photo.png'); assert.equal(options.maxBytes, 6 * 1024 * 1024);
      return { bytes: png, headers: { 'content-type': 'image/png' } };
    }),
    ai: { analyze: async value => { received = value; return FIXTURE_LOOK_PIECES; } },
  }));
  await client.analyze({ url: 'https://images.example.com/photo.png' });
  assert.deepEqual(received, input); assert.equal(received.url, undefined);
});

test('HTTP error envelopes preserve actionable vision failures across the typed client', async () => {
  for (const [status, code, retryable] of [[401, 'AI_NOT_CONFIGURED', false], [429, 'AI_BUSY', true], [503, 'AI_UNAVAILABLE', true]]) {
    const ai = createAnalyzePinProvider({ apiKey: 'server-key', fetcher: async () => json({ error: 'private upstream detail' }, status) });
    await assert.rejects(makeClient(makeHandler({ ai })).analyze(input), error => {
      assert.equal(error.code, code); assert.equal(error.retryable, retryable);
      assert.doesNotMatch(error.message, /private upstream|server-key/); return true;
    });
  }
  const ai = createAnalyzePinProvider({ apiKey: 'key', fetcher: async () => providerReply([{ category: 'top', colors: 'red', description: 'shirt' }]) });
  await assert.rejects(makeClient(makeHandler({ ai })).analyze(input), { code: 'INVALID_AI_RESPONSE', retryable: true });
  assert.throws(() => parseLookPieces([{ category: 'top', description: 'shirt' }]), { code: 'INVALID_AI_RESPONSE' });
});

test('CORS, methods and malformed JSON fail before image work', async () => {
  let calls = 0;
  const handler = makeHandler({ allowedOrigins: ['https://app.example'], resolveImage: async () => { calls++; return input; } });
  const preflight = await handler(new Request('https://edge.example', { method: 'OPTIONS', headers: { origin: 'https://app.example' } }));
  assert.equal(preflight.status, 204); assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://app.example');
  assert.equal((await handler(request(input, { origin: 'https://other.example' }))).status, 403);
  assert.equal((await handler(new Request('https://edge.example'))).status, 405);
  const malformed = new Request('https://edge.example', { method: 'POST', headers: { authorization: 'Bearer user-session', 'content-type': 'application/json' }, body: '{broken' });
  assert.equal((await handler(malformed)).status, 400);
  assert.equal(calls, 0);
});

test('D inspiration persistence uses the same validated vision provider and preserves its failures', async () => {
  const ai = createAIProvider({ apiKey: 'server-key', model: 'vision', fetcher: async () => providerReply() });
  assert.deepEqual(await ai.analyze({ bytes: png, mimeType: 'image/png' }), FIXTURE_LOOK_PIECES);
  const down = createAIProvider({ apiKey: 'server-key', model: 'vision', fetcher: async () => json({}, 429) });
  const handler = createDomainHandler({ ...base, ai: down, fetcher: async () => json({ id: 'alice' }) });
  const response = await handler(request({ action: 'analyze', input }));
  assert.equal(response.status, 429); assert.equal((await response.json()).error.code, 'AI_BUSY');
});

test('D refuses invalid pieces from an injected provider before writing private storage', async () => {
  let calls = 0;
  const handler = createDomainHandler({ ...base,
    ai: { analyze: async () => [{ category: 'spaceship', colors: [], description: 'invalid' }] },
    fetcher: async url => { calls++; assert.match(url, /\/auth\/v1\/user$/); return json({ id: 'alice' }); },
  });
  const response = await handler(request({ action: 'analyze', input }));
  assert.equal(response.status, 502); assert.equal((await response.json()).error.code, 'INVALID_AI_RESPONSE');
  assert.equal(calls, 1);
});
