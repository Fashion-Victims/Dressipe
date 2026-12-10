import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseWardrobe } from '../../src/features/wardrobe/api.ts';

const user = 'demo-user-001';
const session = { userId: user, accessToken: 'jwt-token' };
const row = (changes = {}) => ({
  id: 'g-1',
  user_id: user,
  name: 'Camiseta blanca',
  image_path: user + '/tee.png',
  category: 'top',
  colors: ['blanco'],
  seasons: ['verano'],
  style_tags: ['básico'],
  tryonable: true,
  status: 'ready',
  archived: false,
  created_at: '2026-12-09T12:00:00Z',
  ...changes,
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

function wardrobe(fetcher, override = {}) {
  return createSupabaseWardrobe({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    session,
    fetcher,
    ...override,
  });
}

test('listGarments authenticates, scopes to the user and maps snake_case rows', async () => {
  let captured;
  const port = wardrobe(async (url, init) => {
    captured = { url, init };
    return json([row()]);
  });
  const garments = await port.listGarments();
  assert.equal(garments.length, 1);
  assert.equal(garments[0].id, 'g-1');
  assert.deepEqual(garments[0].styleTags, ['básico']);
  assert.equal(garments[0].createdAt, '2026-12-09T12:00:00Z');
  assert.match(captured.url, /\/rest\/v1\/garments\?select=/);
  assert.match(captured.url, /user_id=eq\.demo-user-001/);
  assert.equal(captured.init.headers.apikey, 'public-key');
  assert.equal(captured.init.headers.Authorization, 'Bearer jwt-token');
});

test('filters are applied consistently on the client and hidden rows are dropped', async () => {
  const port = wardrobe(async () =>
    json([
      row(),
      row({ id: 'g-2', category: 'bottom', colors: ['azul'] }),
      row({ id: 'g-3', archived: true }),
      row({ id: 'g-4', image_path: 'bob/tee.png' }),
    ]),
  );
  const all = await port.listGarments();
  assert.deepEqual(
    all.map((item) => item.id),
    ['g-1', 'g-2'],
  );
  const filtered = await port.listGarments({ category: 'bottom' });
  assert.deepEqual(
    filtered.map((item) => item.id),
    ['g-2'],
  );
});

test('getGarment returns a typed not-found error instead of an empty result', async () => {
  const port = wardrobe(async () => json([]));
  await assert.rejects(
    () => port.getGarment('missing'),
    (error) => {
      assert.equal(error.code, 'NOT_FOUND');
      assert.equal(error.retryable, false);
      return true;
    },
  );
});

test('expired sessions and server failures map to actionable failures', async () => {
  const expired = wardrobe(async () => json({ message: 'expired' }, 401));
  await assert.rejects(
    () => expired.listGarments(),
    (error) => {
      assert.equal(error.code, 'SESSION_EXPIRED');
      assert.equal(error.retryable, false);
      return true;
    },
  );

  const unavailable = wardrobe(async () => json({ message: 'down' }, 503));
  await assert.rejects(
    () => unavailable.listGarments(),
    (error) => {
      assert.equal(error.code, 'UNAVAILABLE');
      assert.equal(error.retryable, true);
      return true;
    },
  );
});

test('network errors are retryable and never leak a raw exception', async () => {
  const port = wardrobe(async () => {
    throw new Error('socket hang up');
  });
  await assert.rejects(
    () => port.listGarments(),
    (error) => {
      assert.equal(error.code, 'NETWORK');
      assert.equal(error.retryable, true);
      assert.doesNotMatch(error.message, /socket/);
      return true;
    },
  );
});

test('resolveAsset signs an owned image and returns an absolute URL', async () => {
  let captured;
  const port = wardrobe(async (url, init) => {
    captured = { url, init };
    assert.equal(init.method, 'POST');
    return json({ signedURL: '/object/sign/garment-images/demo-user-001/tee.png?token=abc' });
  });
  const uri = await port.resolveAsset({ bucket: 'garment-images', path: user + '/tee.png' });
  assert.equal(
    uri,
    'https://project.supabase.co/storage/v1/object/sign/garment-images/demo-user-001/tee.png?token=abc',
  );
  assert.match(
    captured.url,
    /\/storage\/v1\/object\/sign\/garment-images\/demo-user-001\/tee\.png$/,
  );
});

test('foreign or unsafe assets cannot be signed', async () => {
  const port = wardrobe(async () => json({ signedURL: '/x' }));
  await assert.rejects(
    () => port.resolveAsset({ bucket: 'garment-images', path: 'bob/tee.png' }),
    (error) => {
      assert.equal(error.code, 'FORBIDDEN_ASSET');
      return true;
    },
  );
});

test('configuration and session requirements are checked before any request', () => {
  assert.throws(
    () =>
      createSupabaseWardrobe({
        url: 'http://example.com',
        publishableKey: 'public',
        session,
      }),
    (error) => {
      assert.equal(error.code, 'CONFIGURATION');
      return true;
    },
  );
  assert.throws(
    () =>
      createSupabaseWardrobe({
        url: 'https://project.supabase.co',
        publishableKey: 'public',
        session: { userId: user, accessToken: '' },
      }),
    (error) => {
      assert.equal(error.code, 'SESSION_REQUIRED');
      return true;
    },
  );
});

test('uploadGarmentImage sends an owned binary and returns the storage asset', async () => {
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
  let captured;
  const port = createSupabaseWardrobe({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    session,
    readImage: async (uri) => {
      assert.equal(uri, 'file://prepared.jpg');
      return blob;
    },
    fetcher: async (url, init) => {
      captured = { url, init };
      return json({ Key: 'garment-images/demo-user-001/g-1.jpg' });
    },
  });
  const asset = await port.uploadGarmentImage({
    id: 'g-1',
    uri: 'file://prepared.jpg',
    mimeType: 'image/jpeg',
    size: 1024,
  });
  assert.deepEqual(asset, { bucket: 'garment-images', path: 'demo-user-001/g-1.jpg' });
  assert.match(captured.url, /\/storage\/v1\/object\/garment-images\/demo-user-001\/g-1\.jpg$/);
  assert.equal(captured.init.method, 'POST');
  assert.equal(captured.init.headers['Content-Type'], 'image/jpeg');
  assert.equal(captured.init.headers['x-upsert'], 'true');
  assert.equal(captured.init.body, blob);
});

test('uploadGarmentImage rejects oversized or foreign payloads before storing', async () => {
  let read = false;
  const port = createSupabaseWardrobe({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    session,
    readImage: async () => {
      read = true;
      return new Blob([]);
    },
    fetcher: async () => json({}),
  });
  await assert.rejects(
    () =>
      port.uploadGarmentImage({
        id: 'g-1',
        uri: 'file://big.jpg',
        mimeType: 'image/jpeg',
        size: 5 * 1024 * 1024,
      }),
    (error) => {
      assert.equal(error.code, 'IMAGE_TOO_LARGE');
      return true;
    },
  );
  assert.equal(read, false);
  await assert.rejects(
    () =>
      port.uploadGarmentImage({
        id: 'g-1',
        uri: 'file://a.jpg',
        mimeType: 'application/pdf',
        size: 1024,
      }),
    (error) => {
      assert.equal(error.code, 'INVALID_IMAGE');
      return true;
    },
  );
});

test('storage rejections map to typed image failures', async () => {
  const port = createSupabaseWardrobe({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    session,
    readImage: async () => new Blob([new Uint8Array([1])], { type: 'image/jpeg' }),
    fetcher: async () => json({ message: 'too large' }, 413),
  });
  await assert.rejects(
    () =>
      port.uploadGarmentImage({
        id: 'g-1',
        uri: 'file://a.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
      }),
    (error) => {
      assert.equal(error.code, 'IMAGE_TOO_LARGE');
      return true;
    },
  );
});

test('createGarment inserts a pending row and maps it back', async () => {
  let body;
  const port = wardrobe(async (url, init) => {
    if (url.endsWith('/rest/v1/garments')) {
      body = JSON.parse(init.body);
      assert.equal(init.headers.Prefer, 'return=representation');
      return json([row({ status: 'pending', colors: ['blanco'] })]);
    }
    return json([row()]);
  });
  const garment = await port.createGarment({
    id: 'g-1',
    userId: user,
    asset: { bucket: 'garment-images', path: user + '/tee.png' },
    category: 'top',
    status: 'pending',
    colors: ['blanco'],
  });
  assert.equal(garment.status, 'pending');
  assert.equal(body.user_id, user);
  assert.equal(body.status, 'pending');
  assert.equal(body.image_path, user + '/tee.png');
});

test('retrying an interrupted creation resolves the existing garment instead of duplicating', async () => {
  const port = wardrobe(async (url, init) => {
    if (init.method === 'POST') return json({ code: '23505', message: 'duplicate' }, 409);
    assert.match(url, /\/rest\/v1\/garments\?select=/);
    assert.match(url, /id=eq\.g-1/);
    return json([row({ status: 'pending' })]);
  });
  const garment = await port.createGarment({
    id: 'g-1',
    userId: user,
    asset: { bucket: 'garment-images', path: user + '/tee.png' },
    category: 'top',
    status: 'pending',
  });
  assert.equal(garment.id, 'g-1');
});

test('a garment draft cannot be created for another user', async () => {
  let called = false;
  const port = wardrobe(async () => {
    called = true;
    return json([]);
  });
  await assert.rejects(
    () =>
      port.createGarment({
        id: 'g-1',
        userId: 'bob',
        asset: { bucket: 'garment-images', path: 'bob/tee.png' },
        category: 'top',
        status: 'pending',
      }),
    (error) => {
      assert.equal(error.code, 'FORBIDDEN_ASSET');
      return true;
    },
  );
  assert.equal(called, false);
});

const aiTags = {
  category: 'top',
  colors: ['blanco'],
  seasons: ['verano'],
  styleTags: ['casual'],
  tryonable: true,
};

test('tagGarment calls the edge function and validates its suggestion', async () => {
  let captured;
  const port = wardrobe(async (url, init) => {
    captured = { url, init };
    return json({ ok: true, data: aiTags });
  });
  const tags = await port.tagGarment('g-1');
  assert.deepEqual(tags, aiTags);
  assert.match(captured.url, /\/functions\/v1\/tag-garment$/);
  assert.equal(captured.init.headers.Authorization, 'Bearer jwt-token');
  assert.deepEqual(JSON.parse(captured.init.body), { garmentId: 'g-1' });
});

test('malformed or unavailable AI responses surface as typed domain errors', async () => {
  const invalid = wardrobe(async () =>
    json({
      ok: false,
      error: { code: 'INVALID_AI_RESPONSE', message: 'no válido', retryable: true },
    }),
  );
  await assert.rejects(
    () => invalid.tagGarment('g-1'),
    (error) => {
      assert.equal(error.code, 'INVALID_AI_RESPONSE');
      assert.equal(error.retryable, true);
      return true;
    },
  );

  const badShape = wardrobe(async () => json({ ok: true, data: { ...aiTags, category: 'hat' } }));
  await assert.rejects(
    () => badShape.tagGarment('g-1'),
    (error) => {
      assert.equal(error.code, 'INVALID_TAGS');
      return true;
    },
  );
});

test('updateGarmentTags patches the owned garment and marks it ready', async () => {
  let captured;
  const port = wardrobe(async (url, init) => {
    captured = { url, init };
    return json([row({ status: 'ready', colors: ['blanco'], seasons: ['verano'] })]);
  });
  const garment = await port.updateGarmentTags({ id: 'g-1', userId: user, tags: aiTags });
  assert.equal(garment.status, 'ready');
  assert.match(captured.url, /id=eq\.g-1/);
  assert.match(captured.url, /user_id=eq\.demo-user-001/);
  assert.equal(captured.init.method, 'PATCH');
  const body = JSON.parse(captured.init.body);
  assert.equal(body.status, 'ready');
  assert.deepEqual(body.colors, ['blanco']);
  assert.equal(body.tryonable, true);
});

test('a tag update cannot target another user', async () => {
  let called = false;
  const port = wardrobe(async () => {
    called = true;
    return json([]);
  });
  await assert.rejects(
    () => port.updateGarmentTags({ id: 'g-1', userId: 'bob', tags: aiTags }),
    (error) => {
      assert.equal(error.code, 'FORBIDDEN_ASSET');
      return true;
    },
  );
  assert.equal(called, false);
});

const eventRow = (day) => ({
  event_id: 'e' + day,
  wear_events: {
    id: 'e' + day,
    outfit_id: 'o1',
    occurred_at: '2026-12-0' + day + 'T09:00:00Z',
    user_id: user,
  },
});

test('usage counts immutable events and resolves the outfits that were worn', async () => {
  const calls = [];
  const port = wardrobe(async (url) => {
    calls.push(url);
    if (url.includes('/rest/v1/wear_event_items')) {
      assert.match(url, /wear_events\.user_id=eq\.demo-user-001/);
      return json([1, 2, 3, 4, 5].map(eventRow));
    }
    if (url.includes('/rest/v1/outfits')) {
      return json([
        {
          id: 'o1',
          user_id: user,
          garment_ids: ['g-2', 'g-3'],
          occasion: 'Casual',
          explanation: 'x',
        },
      ]);
    }
    throw new Error('unexpected ' + url);
  });
  const usage = await port.getGarmentUsage('g-1');
  assert.equal(usage.wornCount, 5);
  assert.equal(usage.lastWornAt, '2026-12-05T09:00:00Z');
  assert.equal(usage.outfits.length, 1);
  assert.deepEqual(usage.outfits[0].garmentIds, ['g-2', 'g-3']);
  assert.equal(calls.length, 2);

  const outfits = await port.listOutfitsByGarment('g-1');
  assert.deepEqual(
    outfits.map((outfit) => outfit.id),
    ['o1'],
  );
});

test('an unworn garment skips the outfits request entirely', async () => {
  const calls = [];
  const port = wardrobe(async (url) => {
    calls.push(url);
    return json([]);
  });
  const usage = await port.getGarmentUsage('g-1');
  assert.equal(usage.wornCount, 0);
  assert.equal(usage.lastWornAt, undefined);
  assert.deepEqual(usage.outfits, []);
  assert.equal(calls.length, 1);
});

test('archiving keeps the row and flags it as archived', async () => {
  let captured;
  const port = wardrobe(async (url, init) => {
    captured = { url, init };
    return json([row({ archived: true })]);
  });
  const garment = await port.archiveGarment('g-1');
  assert.equal(garment.archived, true);
  assert.equal(captured.init.method, 'PATCH');
  assert.deepEqual(JSON.parse(captured.init.body), { archived: true });
});

test('deleting removes the private image and then the garment row', async () => {
  const calls = [];
  const port = wardrobe(async (url, init) => {
    calls.push({ url, method: init?.method });
    if (url.includes('/rest/v1/garments?select=') && init?.method === 'GET') return json([row()]);
    if (url.includes('/storage/v1/object/garment-images/')) {
      assert.equal(init.method, 'DELETE');
      assert.deepEqual(JSON.parse(init.body).prefixes, [user + '/tee.png']);
      return json({});
    }
    if (url.includes('/rest/v1/garments?id=eq.')) {
      assert.equal(init.method, 'DELETE');
      return new Response(null, { status: 204 });
    }
    throw new Error('unexpected ' + url);
  });
  await port.deleteGarment('g-1');
  const deletedStorage = calls.find((c) => c.url.includes('/storage/v1/object/'));
  const deletedRow = calls.find((c) => c.url.includes('/rest/v1/garments?id=eq.'));
  assert.ok(deletedStorage);
  assert.ok(deletedRow);
});

test('usage resolves the current outfit composition from outfit_items', async () => {
  const port = wardrobe(async (url) => {
    if (url.includes('/rest/v1/wear_event_items')) return json([eventRow(1)]);
    if (url.includes('/rest/v1/outfits')) {
      assert.match(url, /outfit_items\(garment_id\)/);
      return json([
        {
          id: 'o1',
          user_id: user,
          occasion: 'Casual',
          explanation: null,
          outfit_items: [{ garment_id: 'g-2' }, { garment_id: 'g-3' }],
        },
      ]);
    }
    throw new Error('unexpected ' + url);
  });
  const usage = await port.getGarmentUsage('g-1');
  assert.equal(usage.wornCount, 1);
  assert.deepEqual(usage.outfits[0].garmentIds, ['g-2', 'g-3']);
});
