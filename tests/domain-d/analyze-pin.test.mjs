import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolvePinImage } from '../../supabase/functions/_shared/d-analyze-pin-image.mjs';
const png = readFileSync(new URL('../../assets/domain-d/top.png', import.meta.url));
const imageRequest = { image: { base64: png.toString('base64'), mimeType: 'image/png' } };
import {
  FIXTURE_LOOK_PIECES,
  MAX_LOOK_PIECES,
  parseAnalyzePinRequest,
  parseLookPieces,
} from '../../src/contracts/lookbook/analyzePin.ts';
import { createAnalyzePinHandler } from '../../supabase/functions/_shared/d-analyze-pin-handler.mjs';
import { createAnalyzePinProvider } from '../../supabase/functions/_shared/d-analyze-pin-ai.mjs';

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const request = (body, headers = {}) =>
  new Request('https://edge.example/analyze-pin', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer user-token',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
const authBackend = async (url) => {
  assert.match(url, /\/auth\/v1\/user$/);
  return json({ id: 'user-a' });
};
const handler = (ai, fetcher = authBackend) =>
  createAnalyzePinHandler({
    url: 'https://project.supabase.co',
    publishableKey: 'public',
    ai,
    fetcher,
    resolveImage: (input) => resolvePinImage(input, async () => ({ headers: {'content-type': 'image/png'}, bytes: png })),
  });

test('fixture look pieces match the public inspiration shape', () => {
  assert.deepEqual(parseLookPieces(FIXTURE_LOOK_PIECES), FIXTURE_LOOK_PIECES);
  assert.ok(FIXTURE_LOOK_PIECES.length > 0 && FIXTURE_LOOK_PIECES.length <= MAX_LOOK_PIECES);
});

test('vision output is validated: categories, colours and descriptions', () => {
  assert.throws(() => parseLookPieces([]));
  assert.throws(() => parseLookPieces([{ category: 'hat', colors: [], description: 'x' }]));
  assert.throws(() => parseLookPieces([{ category: 'top', colors: [], description: '' }]));
  const pieces = parseLookPieces([
    { category: 'top', colors: ['blanco', 'blanco'], description: 'Camiseta  blanca' },
  ]);
  assert.deepEqual(pieces[0].colors, ['blanco']);
  assert.equal(pieces[0].description, 'Camiseta blanca');
});

test('an analyse request accepts one image or one safe HTTPS URL, never both', () => {
  const image = parseAnalyzePinRequest({
    image: { base64: png.toString('base64'), mimeType: 'image/png' },
  });
  assert.ok('image' in image);
  assert.throws(() => parseAnalyzePinRequest({}));
  assert.throws(() =>
    parseAnalyzePinRequest({
      image: { base64: png.toString('base64'), mimeType: 'image/png' },
      url: 'https://example.com/a.jpg',
    }),
  );
  const url = parseAnalyzePinRequest({ url: 'https://example.com/look.jpg' });
  assert.deepEqual(url, { url: 'https://example.com/look.jpg' });
  for (const bad of [
    'http://example.com/a.jpg',
    'https://user:pass@example.com/a.jpg',
    'https://localhost/a.jpg',
    'https://127.0.0.1/a.jpg',
    'https://192.168.1.10/a.jpg',
    'not-a-url',
  ]) {
    assert.throws(() => parseAnalyzePinRequest({ url: bad }), bad);
  }
});

test('image type and size limits are enforced before any AI call', () => {
  assert.throws(
    () => parseAnalyzePinRequest({ image: { base64: png.toString('base64'), mimeType: 'image/gif' } }),
    (error) => {
      assert.equal(error.code, 'UNSUPPORTED_IMAGE');
      return true;
    },
  );
  const huge = 'A'.repeat(9_000_000);
  assert.throws(
    () => parseAnalyzePinRequest({ image: { base64: huge, mimeType: 'image/png' } }),
    (error) => {
      assert.equal(error.code, 'IMAGE_TOO_LARGE');
      return true;
    },
  );
});

test('the edge handler authenticates and returns validated pieces', async () => {
  let received;
  const respond = handler({
    async analyze(input) {
      received = input;
      return FIXTURE_LOOK_PIECES;
    },
  });
  const result = await (
    await respond(request({ image: { base64: png.toString('base64'), mimeType: 'image/png' } }))
  ).json();
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, { pieces: FIXTURE_LOOK_PIECES, mode: 'real' });
  assert.ok('image' in received);
});

test('a HTTPS image is materialized before it reaches the injected provider', async () => {
  let received;
  const respond = handler({
    async analyze(input) {
      received = input;
      return FIXTURE_LOOK_PIECES;
    },
  });
  const result = await (await respond(request({ url: 'https://example.com/look.jpg' }))).json();
  assert.equal(result.ok, true);
  assert.deepEqual(received, imageRequest);
});

test('malformed AI output never reaches the client as trusted data', async () => {
  const respond = handler({
    async analyze() {
      return [{ category: 'spaceship' }];
    },
  });
  const response = await respond(request({ url: 'https://example.com/look.jpg' }));
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_AI_RESPONSE');
  assert.equal(result.error.retryable, true);
});

test('provider outages are retryable and never leak the provider error', async () => {
  const respond = handler({
    async analyze() {
      throw new Error('upstream secret failure');
    },
  });
  const response = await respond(request({ url: 'https://example.com/look.jpg' }));
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.error.retryable, true);
  assert.doesNotMatch(result.error.message, /secret/);
});

test('authentication is required before the AI call', async () => {
  let called = false;
  const respond = handler({
    async analyze() {
      called = true;
      return FIXTURE_LOOK_PIECES;
    },
  });
  const anonymous = await respond(
    new Request('https://edge.example/analyze-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/look.jpg' }),
    }),
  );
  assert.equal(anonymous.status, 401);
  assert.equal(called, false);

  const expired = await handler(
    {
      async analyze() {
        return FIXTURE_LOOK_PIECES;
      },
    },
    async () => json({ message: 'expired' }, 401),
  )(request({ url: 'https://example.com/look.jpg' }));
  assert.equal(expired.status, 401);
  assert.equal(called, false);
});

test('the vision provider parses fenced JSON and maps provider failures', async () => {
  const ok = createAnalyzePinProvider({
    apiKey: 'secret',
    fetcher: async () =>
      json({
        choices: [
          {
            message: {
              content: '```json\n' + JSON.stringify({ pieces: FIXTURE_LOOK_PIECES }) + '\n```',
            },
          },
        ],
      }),
  });
  assert.deepEqual(await ok.analyze(imageRequest), FIXTURE_LOOK_PIECES);

  const missingKey = createAnalyzePinProvider({ fetcher: async () => json({}) });
  await assert.rejects(
    () => missingKey.analyze(imageRequest),
    (error) => {
      assert.equal(error.code, 'AI_NOT_CONFIGURED');
      return true;
    },
  );

  const busy = createAnalyzePinProvider({ apiKey: 'secret', fetcher: async () => json({}, 429) });
  await assert.rejects(
    () => busy.analyze(imageRequest),
    (error) => {
      assert.equal(error.code, 'AI_BUSY');
      assert.equal(error.retryable, true);
      return true;
    },
  );

  const down = createAnalyzePinProvider({ apiKey: 'secret', fetcher: async () => json({}, 503) });
  await assert.rejects(
    () => down.analyze(imageRequest),
    (error) => {
      assert.equal(error.code, 'AI_UNAVAILABLE');
      assert.equal(error.retryable, true);
      return true;
    },
  );
});

test('the provider sends image bytes as a data URL and rejects empty responses', async () => {
  let body;
  const provider = createAnalyzePinProvider({
    apiKey: 'secret',
    fetcher: async (url, init) => {
      body = JSON.parse(init.body);
      return json({
        choices: [{ message: { content: JSON.stringify({ pieces: FIXTURE_LOOK_PIECES }) } }],
      });
    },
  });
  await provider.analyze({ image: { base64: png.toString('base64'), mimeType: 'image/png' } });
  const imageUrl = body.messages[1].content[1].image_url.url;
  assert.equal(imageUrl, 'data:image/png;base64,' + png.toString('base64'));

  const empty = createAnalyzePinProvider({
    apiKey: 'secret',
    fetcher: async () => json({ choices: [{ message: { content: '' } }] }),
  });
  await assert.rejects(
    () => empty.analyze(imageRequest),
    (error) => {
      assert.equal(error.code, 'INVALID_AI_RESPONSE');
      return true;
    },
  );
});

test('invalid input is rejected before the AI provider runs', async () => {
  let called = false;
  const respond = handler({
    async analyze() {
      called = true;
      return FIXTURE_LOOK_PIECES;
    },
  });
  const response = await respond(request({}));
  const result = await response.json();
  assert.equal(response.status, 400);
  assert.equal(result.error.code, 'INVALID_INPUT');
  assert.equal(called, false);
});
