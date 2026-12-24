// US-12.1/12.2 (#21, #22): `tryon` Edge Function with a fake Supabase and a fake Clothsy.
// No network, no credits. RLS/cap are proven in supabase/tests/a_tryons_rls.test.sql.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONSENT_VERSION } from '../../src/contracts/account/index.ts';
import {
  TRYON_TIMEOUT_MS,
  createTryonHandler,
  garmentTitle,
  publicTryon,
} from '../../supabase/functions/_shared/a-tryon-handler.mjs';
import {
  clothsyError,
  createClothsyProvider,
  createMockTryonProvider,
} from '../../supabase/functions/_shared/a-tryon-clothsy.mjs';

const SB = 'https://p.supabase.co';
const CLOTHSY = 'https://api.clothsy.test/api/v1';
const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const TOP = 'aaaaaaaa-0000-4000-8000-000000000001';
const JEANS = 'aaaaaaaa-0000-4000-8000-000000000002';
const SHOES = 'aaaaaaaa-0000-4000-8000-000000000003';
const BOB_TOP = 'bbbbbbbb-0000-4000-8000-000000000001';
const OUTFIT = 'cccccccc-0000-4000-8000-000000000001';
const KEY = 'idem-key-0001';

const json = (value, status = 200, headers = {}) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
const image = (type = 'image/jpeg') =>
  new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': type } });

/** In-memory Supabase (auth, REST, RPC, storage) + Clothsy. */
function world(overrides = {}) {
  let clock = Date.parse('2026-12-14T10:00:00Z');
  let seq = 0;
  const state = {
    profile: {
      consent: {
        acceptedAt: '2026-12-10T09:00:00Z',
        version: CONSENT_VERSION,
        adultConfirmed: true,
      },
      body_photo_path: ALICE + '/body.jpg',
    },
    garments: [
      {
        id: TOP,
        user_id: ALICE,
        name: 'Cárdigan de punto',
        image_path: ALICE + '/top.jpg',
        category: 'top',
        tryonable: true,
        status: 'ready',
        archived: false,
      },
      {
        id: JEANS,
        user_id: ALICE,
        image_path: ALICE + '/jeans.png',
        category: 'bottom',
        tryonable: true,
        status: 'ready',
        archived: false,
      },
      {
        id: SHOES,
        user_id: ALICE,
        image_path: ALICE + '/shoes.jpg',
        category: 'shoes',
        tryonable: true,
        status: 'ready',
        archived: false,
      },
      {
        id: BOB_TOP,
        user_id: BOB,
        image_path: BOB + '/top.jpg',
        category: 'top',
        tryonable: true,
        status: 'ready',
        archived: false,
      },
    ],
    outfit: {
      id: OUTFIT,
      user_id: ALICE,
      outfit_items: [{ garment_id: TOP }, { garment_id: JEANS }],
    },
    tryons: [],
    stored: new Map(),
    clothsy: { uploads: [], starts: [], jobs: new Map(), failStart: null, failStatus: null },
    rpc: null,
    copyFails: false,
    ...overrides,
  };
  const calls = [];

  async function fetcher(input, init = {}) {
    const url = String(input);
    const method = init.method ?? 'GET';
    calls.push({ url, method, headers: init.headers ?? {} });

    // ---- Supabase ----
    if (url === SB + '/auth/v1/user') {
      return init.headers.Authorization === 'Bearer alice-token'
        ? json({ id: ALICE })
        : json({}, 401);
    }
    if (url.startsWith(SB + '/rest/v1/profiles')) return json([state.profile]);
    if (url.startsWith(SB + '/rest/v1/outfits')) {
      return json(
        url.includes('id=eq.' + OUTFIT) && url.includes('user_id=eq.' + ALICE)
          ? [state.outfit]
          : [],
      );
    }
    if (url.startsWith(SB + '/rest/v1/garments')) {
      const user = /user_id=eq\.([^&]+)/.exec(url)[1];
      const ids = /id=in\.\(([^)]*)\)/.exec(url)[1].split(',');
      return json(state.garments.filter((g) => g.user_id === user && ids.includes(g.id)));
    }
    if (url === SB + '/rest/v1/rpc/a_start_tryons') {
      const body = JSON.parse(init.body);
      state.rpcArgs = body;
      if (state.rpc) return state.rpc(body);
      return json(
        body.p_garment_ids.map((garment) => {
          const existing = state.tryons.find(
            (t) => t.idempotency_key === body.p_idempotency_key && t.garment_id === garment,
          );
          if (existing) return existing;
          seq += 1;
          const row = {
            id: 'dddddddd-0000-4000-8000-' + String(seq).padStart(12, '0'),
            user_id: body.p_user_id,
            garment_id: garment,
            outfit_id: body.p_outfit_id,
            status: 'pending',
            image_path: null,
            error_code: null,
            body_photo_path: body.p_body_photo_path,
            idempotency_key: body.p_idempotency_key,
            live: body.p_live,
            provider_job_id: null,
            provider_result_url: null,
            provider_expires_at: null,
            started_at: null,
            created_at: new Date(clock).toISOString(),
          };
          state.tryons.push(row);
          return row;
        }),
      );
    }
    if (url.startsWith(SB + '/rest/v1/tryons')) {
      const id = /id=eq\.([^&]+)/.exec(url)[1];
      const user = /user_id=eq\.([^&]+)/.exec(url)?.[1];
      const row = state.tryons.find((t) => t.id === id && (!user || t.user_id === user));
      if (method === 'PATCH') {
        Object.assign(row, JSON.parse(init.body));
        return json([row]);
      }
      return json(row ? [row] : []);
    }
    if (url.startsWith(SB + '/storage/v1/object/')) {
      const path = decodeURIComponent(url.slice((SB + '/storage/v1/object/').length));
      if (method === 'POST') {
        if (state.copyFails) return json({ message: 'down' }, 500);
        state.stored.set(path, init.headers['Content-Type']);
        return json({ Key: path });
      }
      return image(path.endsWith('.png') ? 'image/png' : 'image/jpeg');
    }

    // ---- Clothsy ----
    const c = state.clothsy;
    if (url === CLOTHSY + '/images') {
      c.uploads.push(init.body.get('file').type);
      return json({ id: 'img_' + c.uploads.length, expiresAt: 'later' }, 201);
    }
    if (url === CLOTHSY + '/tryons') {
      if (c.failStart) return c.failStart();
      const body = JSON.parse(init.body);
      c.starts.push({ body, key: init.headers['Idempotency-Key'] });
      const id = 'tr_' + c.starts.length;
      c.jobs.set(id, { status: 'pending' });
      return json({ id, status: 'pending', pollUrl: '/tryons/' + id }, 202);
    }
    if (url.startsWith(CLOTHSY + '/tryons/')) {
      if (c.failStatus) return c.failStatus();
      return json(c.jobs.get(url.split('/').pop()));
    }
    if (url === 'https://cdn.clothsy.test/r.png') return image('image/png');
    throw new Error('unexpected fetch ' + url);
  }

  const clothsy = createClothsyProvider({
    apiKey: 'clothsy_test',
    baseUrl: CLOTHSY,
    fetcher,
    sleep: async () => {},
  });
  const handler = (provider = clothsy, extra = {}) =>
    createTryonHandler({
      url: SB,
      publishableKey: 'pk',
      serviceRoleKey: 'service',
      provider,
      fetcher,
      now: () => clock,
      ...extra,
    });
  return {
    state,
    calls,
    handler,
    fetcher,
    tick: (ms) => {
      clock += ms;
    },
  };
}

const post = (body, headers = {}) =>
  new Request('https://edge.example/tryon', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer alice-token',
      'Content-Type': 'application/json',
      'Idempotency-Key': KEY,
      ...headers,
    },
    body: JSON.stringify(body),
  });
const poll = (id) =>
  new Request('https://edge.example/tryon?id=' + id, {
    headers: { Authorization: 'Bearer alice-token' },
  });
const read = async (response) => ({ status: response.status, body: await response.json() });

test('POST checks everything, reserves credits and starts one Clothsy job per garment', async () => {
  const w = world();
  const { status, body } = await read(
    await w.handler()(post({ outfitId: OUTFIT, garmentIds: [TOP, JEANS] })),
  );
  assert.equal(status, 200);
  assert.deepEqual(
    body.tryons.map((t) => [t.garment_id, t.status, t.outfit_id]),
    [
      [TOP, 'processing', OUTFIT],
      [JEANS, 'processing', OUTFIT],
    ],
  );
  // Never leaks provider or internal columns to the app.
  assert.deepEqual(Object.keys(body.tryons[0]).sort(), [
    'created_at',
    'error_code',
    'garment_id',
    'garment_x',
    'garment_y',
    'id',
    'image_path',
    'outfit_id',
    'status',
    'user_id',
  ]);
  assert.equal(w.state.rpcArgs.p_live, true);
  assert.equal(w.state.rpcArgs.p_global_cap, 90);
  assert.equal(w.state.rpcArgs.p_body_photo_path, ALICE + '/body.jpg');
  // Body photo uploaded once, then one garment image per job.
  assert.deepEqual(w.state.clothsy.uploads, ['image/jpeg', 'image/jpeg', 'image/png']);
  assert.equal(w.state.clothsy.starts.length, 2);
  const [first] = w.state.clothsy.starts;
  assert.equal(first.body.consent, true);
  assert.equal(first.body.title, 'Cárdigan de punto', 'the garment name tells Clothsy what it is');
  assert.equal(w.state.clothsy.starts[1].body.title, 'Trousers');
  assert.equal(first.body.personImageId, 'img_1');
  assert.equal(first.key, body.tryons[0].id, 'Clothsy Idempotency-Key = our row id');
  // The Clothsy key travels only to Clothsy.
  for (const call of w.calls.filter((c) => !c.url.startsWith(CLOTHSY))) {
    assert.doesNotMatch(JSON.stringify(call.headers), /clothsy_test/);
  }
});

test('POST rejects missing session, consent, body photo, foreign or non-tryonable garments', async () => {
  const cases = [
    [world(), post({ garmentIds: [TOP] }, { Authorization: 'Bearer other' }), 401, 'AUTH_REQUIRED'],
    [
      world({ profile: { consent: null, body_photo_path: ALICE + '/b.jpg' } }),
      post({ garmentIds: [TOP] }),
      403,
      'CONSENT_REQUIRED',
    ],
    [
      world({
        profile: {
          consent: { acceptedAt: 'x', version: CONSENT_VERSION, adultConfirmed: true },
          body_photo_path: null,
        },
      }),
      post({ garmentIds: [TOP] }),
      409,
      'BODY_PHOTO_REQUIRED',
    ],
    [world(), post({ garmentIds: [BOB_TOP] }), 404, 'NOT_FOUND'],
    [world(), post({ garmentIds: [SHOES] }), 422, 'GARMENT_NOT_TRYONABLE'],
    [world(), post({ outfitId: OUTFIT, garmentIds: [SHOES] }), 400, 'INVALID_INPUT'],
    [world(), post({ garmentIds: [TOP] }, { 'Idempotency-Key': 'short' }), 400, 'INVALID_INPUT'],
    [world(), post({ garmentIds: [TOP], userId: BOB }), 400, 'INVALID_INPUT'],
  ];
  for (const [w, request, status, code] of cases) {
    const result = await read(await w.handler()(request));
    assert.equal(result.status, status, code);
    assert.equal(result.body.error.code, code);
    assert.equal(w.state.clothsy.starts.length, 0, code + ' never reaches Clothsy');
  }
});

test('garment rows outside the owner folder are rejected before storage or provider reads', async () => {
  for (const bad of [
    BOB + '/private.png',
    ALICE + '/../' + BOB + '/private.png',
    'https://evil.example/garment.png',
    ALICE + '/bad%2e%2e/private.png',
  ]) {
    const w = world({
      garments: [
        {
          id: TOP,
          user_id: ALICE,
          name: 'Camiseta',
          image_path: bad,
          category: 'top',
          tryonable: true,
          status: 'ready',
          archived: false,
        },
      ],
    });
    const result = await read(await w.handler()(post({ garmentIds: [TOP] })));
    assert.equal(result.status, 403, bad);
    assert.equal(result.body.error.code, 'FORBIDDEN_ASSET', bad);
    assert.equal(w.state.clothsy.starts.length, 0, bad);
    assert.equal(w.state.rpcArgs, undefined, bad + ' must not reserve credits');
    assert.equal(
      w.calls.some((call) => call.url.startsWith(SB + '/storage/v1/object/')),
      false,
      bad + ' must not read storage with service_role',
    );
  }
});

test('quota and demo errors from a_start_tryons map to clear codes', async () => {
  const quota = world({
    rpc: () => json({ code: 'P0001', message: 'QUOTA_EXCEEDED' }, 400),
  });
  const q = await read(await quota.handler()(post({ garmentIds: [TOP] })));
  assert.equal(q.status, 429);
  assert.equal(q.body.error.code, 'QUOTA_EXCEEDED');

  const demo = world({ rpc: () => json({ code: '42501', message: 'DEMO_READONLY' }, 403) });
  const d = await read(await demo.handler()(post({ garmentIds: [TOP] })));
  assert.equal(d.body.error.code, 'DEMO_READONLY');
  assert.equal(quota.state.clothsy.starts.length + demo.state.clothsy.starts.length, 0);
});

test('a replayed POST does not start a second Clothsy job', async () => {
  const w = world();
  const handler = w.handler();
  await handler(post({ garmentIds: [TOP] }));
  const again = await read(await handler(post({ garmentIds: [TOP] })));
  assert.equal(again.body.tryons.length, 1);
  assert.equal(w.state.clothsy.starts.length, 1);
});

test('polling copies the result to tryon-images and marks the try-on ready', async () => {
  const w = world();
  const handler = w.handler();
  const { body } = await read(await handler(post({ garmentIds: [TOP] })));
  const id = body.tryons[0].id;

  let polled = await read(await handler(poll(id)));
  assert.equal(polled.body.tryon.status, 'processing');

  w.state.clothsy.jobs.set('tr_1', {
    status: 'success',
    resultUrl: 'https://cdn.clothsy.test/r.png',
  });
  w.tick(25_000);
  polled = await read(await handler(poll(id)));
  assert.equal(polled.body.tryon.status, 'ready');
  assert.equal(polled.body.tryon.image_path, ALICE + '/' + id + '.png');
  assert.equal(w.state.stored.get('tryon-images/' + ALICE + '/' + id + '.png'), 'image/png');
  assert.equal(polled.body.tryon.preview_url, undefined);
});

test('if the copy fails the app gets the provider preview with a 24 h expiry, and a later poll retries', async () => {
  const w = world({ copyFails: true });
  const handler = w.handler();
  const { body } = await read(await handler(post({ garmentIds: [TOP] })));
  const id = body.tryons[0].id;
  w.state.clothsy.jobs.set('tr_1', {
    status: 'success',
    resultUrl: 'https://cdn.clothsy.test/r.png',
  });

  let polled = await read(await handler(poll(id)));
  assert.equal(polled.body.tryon.status, 'ready');
  assert.equal(polled.body.tryon.image_path, null);
  assert.equal(polled.body.tryon.preview_url, 'https://cdn.clothsy.test/r.png');
  assert.equal(polled.body.tryon.expires_at, '2026-12-15T10:00:00.000Z');

  w.state.copyFails = false;
  polled = await read(await handler(poll(id)));
  assert.equal(polled.body.tryon.image_path, ALICE + '/' + id + '.png');
  assert.equal(polled.body.tryon.preview_url, undefined);

  // After 24 h without a copy the try-on expires.
  const late = world({ copyFails: true });
  const lateHandler = late.handler();
  const started = await read(await lateHandler(post({ garmentIds: [TOP] })));
  late.state.clothsy.jobs.set('tr_1', {
    status: 'success',
    resultUrl: 'https://cdn.clothsy.test/r.png',
  });
  await lateHandler(poll(started.body.tryons[0].id));
  late.tick(24 * 60 * 60 * 1000 + 1);
  const expired = await read(await lateHandler(poll(started.body.tryons[0].id)));
  assert.equal(expired.body.tryon.status, 'error');
  assert.equal(expired.body.tryon.error_code, 'EXPIRED');
});

test('Clothsy rejections, failed jobs and timeouts end the try-on with a code', async () => {
  const rejected = world();
  rejected.state.clothsy.failStart = () =>
    json({ error: { code: 'GARMENT_REJECTED', message: 'no garment' } }, 422);
  const r = await read(await rejected.handler()(post({ garmentIds: [TOP] })));
  assert.deepEqual(
    [r.body.tryons[0].status, r.body.tryons[0].error_code],
    ['rejected', 'GARMENT_REJECTED'],
  );

  const failed = world();
  const handler = failed.handler();
  const { body } = await read(await handler(post({ garmentIds: [TOP] })));
  failed.state.clothsy.jobs.set('tr_1', {
    status: 'failed',
    message: 'No person detected in photo',
  });
  const f = await read(await handler(poll(body.tryons[0].id)));
  assert.deepEqual(
    [f.body.tryon.status, f.body.tryon.error_code],
    ['rejected', 'PERSON_PHOTO_REJECTED'],
  );

  const slow = world();
  const slowHandler = slow.handler();
  const started = await read(await slowHandler(post({ garmentIds: [TOP] })));
  slow.tick(TRYON_TIMEOUT_MS + 1);
  const t = await read(await slowHandler(poll(started.body.tryons[0].id)));
  assert.deepEqual([t.body.tryon.status, t.body.tryon.error_code], ['error', 'TIMEOUT']);
});

test('a transient Clothsy outage keeps the try-on pending and the next poll starts it', async () => {
  const w = world();
  let down = true;
  w.state.clothsy.failStart = () => (down ? json({ error: { code: 'UNAVAILABLE' } }, 503) : null);
  const handler = w.handler();
  const { body } = await read(await handler(post({ garmentIds: [TOP] })));
  assert.equal(body.tryons[0].status, 'pending');
  // 1 try + 3 retries with backoff, all with the same key.
  const startCalls = w.calls.filter((c) => c.url === CLOTHSY + '/tryons');
  assert.equal(startCalls.length, 4);
  assert.equal(new Set(startCalls.map((c) => c.headers['Idempotency-Key'])).size, 1);

  down = false;
  w.state.clothsy.failStart = null;
  const polled = await read(await handler(poll(body.tryons[0].id)));
  assert.equal(polled.body.tryon.status, 'processing');
});

test('Clothsy errors: 4xx are never retried, out of credits is a final quota error', async () => {
  assert.deepEqual(
    [clothsyError(402, { error: { code: 'INSUFFICIENT_CREDITS' } })].map((e) => [e.kind, e.code]),
    [['final', 'QUOTA_EXCEEDED']],
  );
  assert.equal(clothsyError(422, { code: 'PERSON_PHOTO_REJECTED' }).kind, 'rejected');
  // Documented shape: human text in `error`, stable `code` next to it.
  const documented = clothsyError(422, {
    error: 'Please use a clear photo of one adult person.',
    code: 'PERSON_PHOTO_REJECTED',
  });
  assert.deepEqual([documented.kind, documented.code], ['rejected', 'PERSON_PHOTO_REJECTED']);
  assert.equal(clothsyError(422, { error: 'x', code: 'IMAGE_REJECTED' }).code, 'GARMENT_REJECTED');
  assert.equal(clothsyError(429, {}).kind, 'transient');
  assert.equal(clothsyError(500, null).kind, 'transient');
  assert.equal(clothsyError(400, { error: { code: 'INVALID_IMAGE_URL' } }).kind, 'final');

  let calls = 0;
  const provider = createClothsyProvider({
    apiKey: 'k',
    baseUrl: CLOTHSY,
    sleep: async () => {},
    fetcher: async () => {
      calls += 1;
      return json({ error: { code: 'INVALID_API_KEY' } }, 401);
    },
  });
  await assert.rejects(() => provider.status('tr_1'), { kind: 'final' });
  assert.equal(calls, 1);

  const webp = createClothsyProvider({ apiKey: 'k', fetcher: async () => assert.fail('no call') });
  await assert.rejects(
    () => webp.uploadImage({ bytes: new Uint8Array(1), contentType: 'image/webp', name: 'g.webp' }),
    { kind: 'rejected', code: 'GARMENT_REJECTED' },
  );
  const noKey = createClothsyProvider({ apiKey: '', fetcher: async () => assert.fail('no call') });
  await assert.rejects(() => noKey.status('x'), { kind: 'final' });
});

test('mock provider: no Clothsy call, not live, result is a private copy after the delay', async () => {
  const w = world();
  const mock = createMockTryonProvider({
    delayMs: 4000,
    now: () => Date.parse('2026-12-14T10:00:00Z'),
  });
  const handler = w.handler(mock);
  const { body } = await read(await handler(post({ garmentIds: [TOP, JEANS] })));
  assert.equal(w.state.rpcArgs.p_live, false);
  assert.deepEqual(
    body.tryons.map((t) => t.status),
    ['processing', 'processing'],
  );

  let polled = await read(await handler(poll(body.tryons[0].id)));
  assert.equal(polled.body.tryon.status, 'processing');

  const later = createMockTryonProvider({ now: () => Date.parse('2026-12-14T10:00:05Z') });
  polled = await read(await w.handler(later)(poll(body.tryons[0].id)));
  assert.equal(polled.body.tryon.status, 'ready');
  assert.match(polled.body.tryon.image_path, new RegExp('^' + ALICE + '/'));
  assert.equal(w.calls.filter((c) => c.url.startsWith(CLOTHSY)).length, 0);

  const reject = world();
  reject.state.garments[0].image_path = ALICE + '/reject-top.jpg';
  const rejHandler = reject.handler(mock);
  const started = await read(await rejHandler(post({ garmentIds: [TOP] })));
  const r = await read(await reject.handler(later)(poll(started.body.tryons[0].id)));
  assert.equal(r.body.tryon.error_code, 'GARMENT_REJECTED');
});

test('CORS: allowed origins get headers, others are refused; only GET/POST/OPTIONS', async () => {
  const w = world();
  const handler = w.handler(undefined, { allowedOrigins: ['http://localhost:8081'] });
  const options = await handler(
    new Request('https://edge.example/tryon', {
      method: 'OPTIONS',
      headers: { origin: 'http://localhost:8081' },
    }),
  );
  assert.equal(options.status, 204);
  assert.match(options.headers.get('access-control-allow-headers'), /idempotency-key/);
  const denied = await handler(
    new Request('https://edge.example/tryon', {
      method: 'POST',
      headers: { origin: 'https://evil' },
    }),
  );
  assert.equal(denied.status, 403);
  const del = await handler(new Request('https://edge.example/tryon', { method: 'DELETE' }));
  assert.equal(del.status, 405);
});

test('Clothsy title: garment name, else a garment type word, max 120 chars', () => {
  assert.equal(
    garmentTitle({ name: '  Linen summer dress ', category: 'dress' }),
    'Linen summer dress',
  );
  assert.equal(garmentTitle({ name: '', category: 'outerwear' }), 'Jacket');
  assert.equal(garmentTitle({ category: 'unknown' }), 'Garment');
  assert.equal(garmentTitle({ name: 'x'.repeat(200), category: 'top' }).length, 120);
});

test('publicTryon hides provider data once the image is ours', () => {
  const row = {
    id: 't',
    user_id: ALICE,
    garment_id: TOP,
    status: 'ready',
    image_path: ALICE + '/t.png',
    provider_result_url: 'https://cdn/r.png',
    provider_job_id: 'tr_1',
    idempotency_key: KEY,
  };
  const out = publicTryon(row);
  assert.equal(out.preview_url, undefined);
  assert.equal(out.provider_job_id, undefined);
  assert.equal(out.idempotency_key, undefined);
});

// #90: the vision locator puts the garment dot on the tried garment; failures never block.
async function readyWith(locator) {
  const w = world();
  const handler = w.handler(undefined, { locator });
  const { body } = await read(await handler(post({ garmentIds: [TOP] })));
  const id = body.tryons[0].id;
  await handler(poll(id));
  w.state.clothsy.jobs.set('tr_1', {
    status: 'success',
    resultUrl: 'https://cdn.clothsy.test/r.png',
  });
  w.tick(25_000);
  return (await read(await handler(poll(id)))).body.tryon;
}

test('#90 the locator stores where the garment is, with its name and category', async () => {
  const seen = [];
  const tryon = await readyWith({
    async locate(input) {
      seen.push(input);
      return { x: 0.42, y: 0.38 };
    },
  });
  assert.equal(tryon.status, 'ready');
  assert.equal(tryon.garment_x, 0.42);
  assert.equal(tryon.garment_y, 0.38);
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].garment, { name: 'Cárdigan de punto', category: 'top' });
  assert.equal(seen[0].mimeType, 'image/png');
  assert.ok(seen[0].imageBase64.length > 0);
});

test('#90 a failing or empty locator keeps the try-on ready without a point', async () => {
  for (const locator of [
    {
      locate: async () => {
        throw new Error('vision down');
      },
    },
    { locate: async () => null },
    null,
  ]) {
    const tryon = await readyWith(locator);
    assert.equal(tryon.status, 'ready');
    assert.equal(tryon.garment_x, null);
    assert.equal(tryon.garment_y, null);
  }
});
