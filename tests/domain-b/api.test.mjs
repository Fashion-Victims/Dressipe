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
