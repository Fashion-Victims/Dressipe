import test from 'node:test';
import assert from 'node:assert/strict';
import { createTagHandler } from '../../supabase/functions/_shared/b-tag-handler.mjs';
import { createVisionProvider } from '../../supabase/functions/_shared/b-tag-ai.mjs';

const validTags = {
  category: 'top',
  colors: ['blanco'],
  seasons: ['verano'],
  styleTags: ['casual'],
  tryonable: true,
};

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });

const request = (body, headers = {}) =>
  new Request('https://edge.example/tag-garment', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer alice-token',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });

function backend(calls = []) {
  return async (url) => {
    calls.push(url);
    if (url.endsWith('/auth/v1/user')) return json({ id: 'alice' });
    if (url.includes('/rest/v1/garments')) {
      assert.match(url, /user_id=eq\.alice/);
      assert.match(url, /id=eq\.g-1/);
      return json([{ image_path: 'alice/g.jpg' }]);
    }
    if (url.includes('/storage/v1/object/sign/garment-images/alice/g.jpg')) {
      return json({ signedURL: '/object/sign/garment-images/alice/g.jpg?token=abc' });
    }
    throw new Error('unexpected ' + url);
  };
}

function handler(ai, fetcher = backend()) {
  return createTagHandler({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    ai,
    fetcher,
  });
}

test('tag-garment reads the owned image, signs it and returns validated tags', async () => {
  let received;
  const respond = handler({
    async tag(input) {
      received = input;
      return validTags;
    },
  });
  const result = await (await respond(request({ garmentId: 'g-1', userId: 'bob' }))).json();
  assert.equal(result.ok, true);
  assert.deepEqual(result.data, validTags);
  assert.equal(
    received.imageUrl,
    'https://project.supabase.co/storage/v1/object/sign/garment-images/alice/g.jpg?token=abc',
  );
  assert.equal(received.userId, 'alice');
});

test('malformed AI output never reaches the client as trusted data', async () => {
  const respond = handler({
    async tag() {
      return { ...validTags, category: 'spaceship' };
    },
  });
  const response = await respond(request({ garmentId: 'g-1' }));
  const result = await response.json();
  assert.equal(response.status, 400);
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'INVALID_AI_RESPONSE');
  assert.equal(result.error.retryable, true);
});

test('provider outages are retryable and never leak the provider error', async () => {
  const respond = handler({
    async tag() {
      throw new Error('upstream secret failure');
    },
  });
  const response = await respond(request({ garmentId: 'g-1' }));
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.ok, false);
  assert.equal(result.error.retryable, true);
  assert.doesNotMatch(result.error.message, /secret/);
});

test('authentication and ownership are enforced before any AI call', async () => {
  let aiCalled = false;
  const respond = handler({
    async tag() {
      aiCalled = true;
      return validTags;
    },
  });
  const anonymous = await respond(
    new Request('https://edge.example/tag-garment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ garmentId: 'g-1' }),
    }),
  );
  assert.equal(anonymous.status, 401);
  assert.equal(aiCalled, false);

  const notFound = handler(
    {
      async tag() {
        aiCalled = true;
        return validTags;
      },
    },
    async (url) => {
      if (url.endsWith('/auth/v1/user')) return json({ id: 'alice' });
      return json([]);
    },
  );
  const missing = await notFound(request({ garmentId: 'g-1' }));
  assert.equal(missing.status, 404);
  assert.equal(aiCalled, false);
});

test('the vision provider parses fenced JSON and surfaces provider failures', async () => {
  const ok = createVisionProvider({
    apiKey: 'secret',
    fetcher: async () =>
      json({
        choices: [{ message: { content: '```json\n' + JSON.stringify(validTags) + '\n```' } }],
      }),
  });
  assert.deepEqual(await ok.tag({ imageUrl: 'https://signed.example/g.jpg' }), validTags);

  const missingKey = createVisionProvider({ fetcher: async () => json({}) });
  await assert.rejects(() => missingKey.tag({ imageUrl: 'x' }), /no está configurado/);

  const down = createVisionProvider({ apiKey: 'secret', fetcher: async () => json({}, 503) });
  await assert.rejects(
    () => down.tag({ imageUrl: 'x' }),
    (error) => {
      assert.equal(error.code, 'AI_UNAVAILABLE');
      assert.equal(error.retryable, true);
      return true;
    },
  );
});
