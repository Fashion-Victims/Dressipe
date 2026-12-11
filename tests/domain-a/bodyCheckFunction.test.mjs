// US-03 (#19): check-body-photo Edge Function (handler + vision provider) with fakes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BODY_CHECK_MAX_BYTES,
  judgeBodyPhoto,
  parseBodyCheckRequest,
  parseBodyCheckResult,
  parseBodyCheckVerdict,
} from '../../src/contracts/account/index.ts';
import { createBodyCheckHandler } from '../../supabase/functions/_shared/a-body-check-handler.mjs';
import { createBodyCheckProvider } from '../../supabase/functions/_shared/a-body-check-ai.mjs';

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const photo = { imageBase64: 'AAAA', mimeType: 'image/jpeg' };
const request = (body, headers = {}) =>
  new Request('https://edge.example/check-body-photo', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer alice-token',
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  });
const auth =
  (ok = true) =>
  async (url) => {
    assert.match(url, /\/auth\/v1\/user$/);
    return ok ? json({ id: 'alice' }) : json({ message: 'bad jwt' }, 401);
  };
const handler = (ai, fetcher = auth()) =>
  createBodyCheckHandler({ url: 'https://p.supabase.co', publishableKey: 'k', ai, fetcher });
const verdict = (value) => ({ inspect: async () => value });

test('judge: one person head to feet passes; selfie, nobody and groups fail', () => {
  assert.deepEqual(judgeBodyPhoto({ personCount: 1, headVisible: true, feetVisible: true }), {
    accepted: true,
  });
  assert.equal(
    judgeBodyPhoto({ personCount: 1, headVisible: true, feetVisible: false }).reason,
    'NOT_FULL_BODY',
  );
  assert.equal(
    judgeBodyPhoto({ personCount: 0, headVisible: false, feetVisible: false }).reason,
    'NO_PERSON',
  );
  assert.equal(
    judgeBodyPhoto({ personCount: 2, headVisible: true, feetVisible: true }).reason,
    'MULTIPLE_PEOPLE',
  );
});

test('strict parsing of request, model verdict and result', () => {
  assert.deepEqual(parseBodyCheckRequest(photo), photo);
  assert.throws(() => parseBodyCheckRequest({ ...photo, mimeType: 'image/gif' }));
  assert.throws(() => parseBodyCheckRequest({ ...photo, imageBase64: 'not base64!' }));
  const big = 'A'.repeat(Math.ceil((BODY_CHECK_MAX_BYTES + 10) / 3) * 4);
  assert.throws(() => parseBodyCheckRequest({ ...photo, imageBase64: big }), /grande/);
  assert.throws(() =>
    parseBodyCheckVerdict({ personCount: '1', headVisible: true, feetVisible: true }),
  );
  assert.throws(() =>
    parseBodyCheckVerdict({ personCount: 1.5, headVisible: true, feetVisible: true }),
  );
  assert.throws(() => parseBodyCheckResult({ accepted: false, reason: 'toString' }));
  assert.throws(() => parseBodyCheckResult({ accepted: 'yes' }));
});

test('handler rejects a selfie and accepts a full-body photo', async () => {
  const selfie = await handler(verdict({ personCount: 1, headVisible: true, feetVisible: false }))(
    request(photo),
  );
  assert.equal(selfie.status, 200);
  assert.deepEqual(await selfie.json(), {
    ok: true,
    data: { accepted: false, reason: 'NOT_FULL_BODY' },
  });
  const full = await handler(verdict({ personCount: 1, headVisible: true, feetVisible: true }))(
    request(photo),
  );
  assert.deepEqual(await full.json(), { ok: true, data: { accepted: true } });
});

test('handler needs a valid session and never calls the model without one', async () => {
  let called = false;
  const ai = { inspect: async () => ((called = true), {}) };
  const noToken = await handler(ai)(request(photo, { Authorization: '' }));
  assert.equal(noToken.status, 401);
  const expired = await handler(ai, auth(false))(request(photo));
  assert.equal(expired.status, 401);
  assert.equal(called, false);
});

test('handler errors: bad input, odd model answer, missing key, foreign origin', async () => {
  const ok = verdict({ personCount: 1, headVisible: true, feetVisible: true });
  assert.equal((await handler(ok)(request({ mimeType: 'image/jpeg' }))).status, 400);
  const odd = await (await handler(verdict({ people: 'one' }))(request(photo))).json();
  assert.equal(odd.error.code, 'INVALID_AI_RESPONSE');
  assert.equal(odd.error.retryable, true);
  const noKey = await handler(createBodyCheckProvider({ apiKey: '' }))(request(photo));
  assert.equal(noKey.status, 503);
  assert.equal((await noKey.json()).error.code, 'AI_NOT_CONFIGURED');
  const foreign = await handler(ok)(request(photo, { Origin: 'https://evil.example' }));
  assert.equal(foreign.status, 403);
  const method = await handler(ok)(new Request('https://edge.example/x', { method: 'GET' }));
  assert.equal(method.status, 405);
});

test('provider sends a low-detail data URL and parses fenced JSON', async () => {
  let sent;
  const provider = createBodyCheckProvider({
    apiKey: 'sk-test',
    fetcher: async (url, init) => {
      sent = { url, body: JSON.parse(init.body) };
      return json({
        choices: [
          {
            message: {
              content: '```json\n{"personCount":1,"headVisible":true,"feetVisible":false}\n```',
            },
          },
        ],
      });
    },
  });
  assert.deepEqual(await provider.inspect(photo), {
    personCount: 1,
    headVisible: true,
    feetVisible: false,
  });
  assert.equal(sent.url, 'https://api.openai.com/v1/chat/completions');
  const image = sent.body.messages[1].content[1].image_url;
  assert.equal(image.url, 'data:image/jpeg;base64,AAAA');
  assert.equal(image.detail, 'low');
});

test('provider leaves out the OpenAI-only detail option for Gemini', async () => {
  let sent;
  const provider = createBodyCheckProvider({
    apiKey: 'gemini-key',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    fetcher: async (url, init) => {
      sent = { url, body: JSON.parse(init.body) };
      return json({
        choices: [
          { message: { content: '{"personCount":1,"headVisible":true,"feetVisible":true}' } },
        ],
      });
    },
  });
  await provider.inspect(photo);
  assert.equal(
    sent.url,
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  );
  assert.equal('detail' in sent.body.messages[1].content[1].image_url, false);
});
