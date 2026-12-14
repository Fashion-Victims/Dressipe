import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXTURE_LOOK_PIECES } from '../../src/contracts/lookbook/analyzePin.ts';
import { createAnalyzePinClient } from '../../src/contracts/lookbook/analyzePinClient.ts';

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const base = {
  url: 'https://project.supabase.co',
  publishableKey: 'public-key',
  session: { accessToken: 'user-token' },
};

test('the client sends a validated request and returns validated pieces', async () => {
  let captured;
  const client = createAnalyzePinClient({
    ...base,
    fetcher: async (url, init) => {
      captured = { url, init };
      return json({ ok: true, data: { pieces: FIXTURE_LOOK_PIECES, mode: 'real' } });
    },
  });
  const pieces = await client.analyze({ image: { base64: 'aGVsbG8=', mimeType: 'image/jpeg' } });
  assert.deepEqual(pieces, FIXTURE_LOOK_PIECES);
  assert.match(captured.url, /\/functions\/v1\/analyze-pin$/);
  assert.equal(captured.init.method, 'POST');
  assert.equal(captured.init.headers.Authorization, 'Bearer user-token');
  assert.equal(captured.init.headers.apikey, 'public-key');
  assert.deepEqual(JSON.parse(captured.init.body), {
    image: { base64: 'aGVsbG8=', mimeType: 'image/jpeg' },
  });
});

test('invalid requests are rejected before hitting the network', async () => {
  let called = false;
  const client = createAnalyzePinClient({
    ...base,
    fetcher: async () => {
      called = true;
      return json({ ok: true, data: { pieces: FIXTURE_LOOK_PIECES } });
    },
  });
  await assert.rejects(
    () =>
      client.analyze({
        image: { base64: 'aGVsbG8=', mimeType: 'image/jpeg' },
        url: 'https://example.com/look.jpg',
      }),
    (error) => {
      assert.equal(error.code, 'INVALID_INPUT');
      return true;
    },
  );
  assert.equal(called, false);
});

test('HTTP failures map to typed, actionable errors', async () => {
  const build = (status) =>
    createAnalyzePinClient({
      ...base,
      fetcher: async () => json({ message: 'nope' }, status),
    });
  await assert.rejects(
    () => build(401).analyze({ url: 'https://example.com/look.jpg' }),
    (error) => {
      assert.equal(error.code, 'AUTH_REQUIRED');
      return true;
    },
  );
  await assert.rejects(
    () => build(429).analyze({ url: 'https://example.com/look.jpg' }),
    (error) => {
      assert.equal(error.code, 'AI_BUSY');
      assert.equal(error.retryable, true);
      return true;
    },
  );
  await assert.rejects(
    () => build(503).analyze({ url: 'https://example.com/look.jpg' }),
    (error) => {
      assert.equal(error.code, 'AI_UNAVAILABLE');
      assert.equal(error.retryable, true);
      return true;
    },
  );
});

test('edge-function error envelopes keep their code and retryable flag', async () => {
  const client = createAnalyzePinClient({
    ...base,
    fetcher: async () =>
      json({
        ok: false,
        error: { code: 'INVALID_AI_RESPONSE', message: 'no válido', retryable: true },
      }),
  });
  await assert.rejects(
    () => client.analyze({ url: 'https://example.com/look.jpg' }),
    (error) => {
      assert.equal(error.code, 'INVALID_AI_RESPONSE');
      assert.equal(error.retryable, true);
      return true;
    },
  );
});

test('malformed success payloads never reach the caller', async () => {
  const client = createAnalyzePinClient({
    ...base,
    fetcher: async () => json({ ok: true, data: { pieces: [{ category: 'spaceship' }] } }),
  });
  await assert.rejects(
    () => client.analyze({ url: 'https://example.com/look.jpg' }),
    (error) => {
      assert.equal(error.code, 'INVALID_AI_RESPONSE');
      return true;
    },
  );
});

test('network and timeout failures are retryable and do not leak details', async () => {
  const network = createAnalyzePinClient({
    ...base,
    fetcher: async () => {
      throw new Error('socket hung up');
    },
  });
  await assert.rejects(
    () => network.analyze({ url: 'https://example.com/look.jpg' }),
    (error) => {
      assert.equal(error.code, 'NETWORK');
      assert.equal(error.retryable, true);
      assert.doesNotMatch(error.message, /socket/);
      return true;
    },
  );

  const slow = createAnalyzePinClient({
    ...base,
    timeoutMs: 20,
    fetcher: (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  });
  await assert.rejects(
    () => slow.analyze({ url: 'https://example.com/look.jpg' }),
    (error) => {
      assert.equal(error.code, 'NETWORK');
      return true;
    },
  );
});

test('configuration and session are checked before any request', () => {
  assert.throws(
    () =>
      createAnalyzePinClient({
        url: 'http://example.com',
        publishableKey: 'public',
        session: { accessToken: 'token' },
      }),
    (error) => {
      assert.equal(error.code, 'CONFIGURATION');
      return true;
    },
  );
  assert.throws(
    () =>
      createAnalyzePinClient({
        url: 'https://project.supabase.co',
        publishableKey: 'public',
        session: { accessToken: '' },
      }),
    (error) => {
      assert.equal(error.code, 'AUTH_REQUIRED');
      return true;
    },
  );
});
