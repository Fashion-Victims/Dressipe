import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseWardrobe } from '../../src/features/wardrobe/api.ts';
import { permissionDenied } from '../../src/features/wardrobe/intakeAccess.ts';

const URL_BASE = 'https://project.supabase.co';

const row = (userId) => ({
  id: 'garment-' + userId,
  user_id: userId,
  name: 'Prenda de ' + userId,
  image_path: userId + '/tee.png',
  category: 'top',
  colors: ['blanco'],
  seasons: ['verano'],
  style_tags: ['casual'],
  tryonable: true,
  status: 'ready',
  archived: false,
  created_at: '2026-12-09T12:00:00Z',
});

function twoUserBackend() {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url, method: init.method, headers: init.headers });
    const token = String(init.headers?.Authorization ?? '');
    const owner =
      token === 'Bearer token-a' ? 'user-a' : token === 'Bearer token-b' ? 'user-b' : null;
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
    if (!owner) return json({ message: 'unauthorized' }, 401);
    if (url.includes('/rest/v1/garments?select=')) {
      const idMatch = url.match(/[?&]id=eq\.([^&]+)/);
      if (idMatch) {
        const id = decodeURIComponent(idMatch[1]);
        return json(id === 'garment-' + owner ? [row(owner)] : []);
      }
      return json([row(owner)]);
    }
    if (url.includes('/rest/v1/garments?')) {
      const idMatch = url.match(/[?&]id=eq\.([^&]+)/);
      const id = idMatch ? decodeURIComponent(idMatch[1]) : '';
      return json(id === 'garment-' + owner ? [row(owner)] : []);
    }
    if (url.includes('/storage/v1/object/garment-images/')) return json({});
    if (url.includes('/rest/v1/wear_event_items')) return json([]);
    throw new Error('unexpected ' + url);
  };
  return { fetcher, calls };
}

function adapter(backend, userId, extra = {}) {
  return createSupabaseWardrobe({
    url: URL_BASE,
    publishableKey: 'public',
    session: { userId, accessToken: 'token-' + userId.slice(-1) },
    fetcher: backend.fetcher,
    ...extra,
  });
}

test('two users only see and mutate their own garments', async () => {
  const backend = twoUserBackend();
  const a = adapter(backend, 'user-a');
  const b = adapter(backend, 'user-b');

  assert.deepEqual(
    (await a.listGarments()).map((g) => g.id),
    ['garment-user-a'],
  );
  assert.deepEqual(
    (await b.listGarments()).map((g) => g.id),
    ['garment-user-b'],
  );

  await assert.rejects(
    () => b.getGarment('garment-user-a'),
    (error) => {
      assert.equal(error.code, 'NOT_FOUND');
      return true;
    },
  );

  await assert.rejects(
    () =>
      b.updateGarmentTags({
        id: 'garment-user-a',
        userId: 'user-a',
        tags: {
          category: 'top',
          colors: ['blanco'],
          seasons: ['verano'],
          styleTags: [],
          tryonable: true,
        },
      }),
    (error) => {
      assert.equal(error.code, 'FORBIDDEN_ASSET');
      return true;
    },
  );

  await assert.rejects(
    () => b.resolveAsset({ bucket: 'garment-images', path: 'user-a/tee.png' }),
    (error) => {
      assert.equal(error.code, 'FORBIDDEN_ASSET');
      return true;
    },
  );

  await assert.rejects(
    () => b.deleteGarment('garment-user-a'),
    (error) => {
      assert.equal(error.code, 'NOT_FOUND');
      return true;
    },
  );
});

test('uploads are written under the authenticated user prefix', async () => {
  const backend = twoUserBackend();
  const b = adapter(backend, 'user-b', {
    readImage: async () => new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }),
  });
  const asset = await b.uploadGarmentImage({
    id: 'new-garment',
    uri: 'file://prepared.jpg',
    mimeType: 'image/jpeg',
    size: 1024,
  });
  assert.equal(asset.path, 'user-b/new-garment.jpg');
  const upload = backend.calls.find(
    (call) => call.method === 'POST' && call.url.includes('/storage/'),
  );
  assert.match(upload.url, /garment-images\/user-b\/new-garment\.jpg$/);
});

test('slow or aborted networks become retryable errors instead of hanging', async () => {
  const port = createSupabaseWardrobe({
    url: URL_BASE,
    publishableKey: 'public',
    session: { userId: 'user-a', accessToken: 'token-a' },
    timeoutMs: 20,
    fetcher: (url, init) =>
      new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  });
  await assert.rejects(
    () => port.listGarments(),
    (error) => {
      assert.equal(error.code, 'NETWORK');
      assert.equal(error.retryable, true);
      return true;
    },
  );
});

test('denied camera or photo permissions map to a clear domain error', () => {
  for (const source of ['camera', 'library']) {
    const error = permissionDenied(source);
    assert.equal(error.code, 'PERMISSION_DENIED');
    assert.equal(error.retryable, false);
    assert.match(error.message, source === 'camera' ? /cámara/ : /fotos/);
  }
});
