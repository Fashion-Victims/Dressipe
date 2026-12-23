import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DELETE_ACCOUNT_BUCKETS,
  DELETE_ACCOUNT_TABLES,
  createDeleteAccountHandler,
} from '../../supabase/functions/_shared/a-delete-account-handler.mjs';

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const request = (body = {}, headers = {}) =>
  new Request('https://edge.example/delete-account', {
    method: 'POST',
    headers: { Authorization: 'Bearer user-token', 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

function backend({
  storageFail = false,
  dbFail = false,
  adminStatus = 200,
  serviceRole = 'service-key',
} = {}) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers, body: init.body });
    if (url.endsWith('/auth/v1/user')) {
      return init.headers?.Authorization === 'Bearer user-token'
        ? json({ id: 'user-a' })
        : json({ message: 'unauthorized' }, 401);
    }
    if (url.includes('/storage/v1/object/list/')) {
      if (storageFail) return json({ message: 'down' }, 503);
      const bucket = url.split('/storage/v1/object/list/')[1];
      const body = JSON.parse(init.body);
      if (bucket === 'garment-images') {
        if (body.offset === 0) {
          return json(Array.from({ length: 100 }, (_, index) => ({ name: 'f' + index + '.png' })));
        }
        if (body.offset === 100) return json([{ name: 'last.png' }]);
        return json([]);
      }
      if (bucket === 'body-photos') return json([{ name: 'body.png' }]);
      return json([]);
    }
    if (url.includes('/storage/v1/object/')) {
      if (storageFail) return json({ message: 'down' }, 503);
      return json({});
    }
    if (url.includes('/rest/v1/')) {
      if (dbFail) return json({ message: 'down' }, 503);
      if (url.includes('/rest/v1/tryons')) return json({ message: 'missing' }, 404);
      return new Response(null, { status: 204 });
    }
    if (url.includes('/auth/v1/admin/users/')) {
      assert.equal(init.headers.Authorization, 'Bearer ' + serviceRole);
      return new Response(null, { status: adminStatus });
    }
    throw new Error('unexpected ' + url);
  };
  return { fetcher, calls };
}

function handler(backendResult, { serviceRoleKey = 'service-key' } = {}) {
  return createDeleteAccountHandler({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    serviceRoleKey,
    fetcher: backendResult.fetcher,
  });
}

test('the deletion inventory covers all contract buckets and tables', () => {
  assert.deepEqual(
    new Set(DELETE_ACCOUNT_BUCKETS),
    new Set([
      'body-photos',
      'avatars',
      'tryon-images',
      'garment-images',
      'inspiration-images',
      'look-images',
    ]),
  );
  for (const table of [
    'profiles',
    'garments',
    'outfits',
    'outfit_items',
    'wear_events',
    'wear_event_items',
    'inspirations',
    'looks',
    'tryons',
  ]) {
    if (table === 'outfit_items' || table === 'wear_event_items') continue; // cascade
    assert.ok(DELETE_ACCOUNT_TABLES.includes(table), table);
  }
});

test('deletes private storage, domain rows and the Auth user from the session identity', async () => {
  const backendResult = backend();
  const response = await handler(backendResult)(request({ userId: 'user-b' }));
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(result, { ok: true, data: { deleted: true } });

  const listCalls = backendResult.calls.filter((call) => call.url.includes('/object/list/'));
  assert.equal(new Set(listCalls.map((call) => call.url.split('/object/list/')[1])).size, 6);
  const deletes = backendResult.calls.filter(
    (call) => call.method === 'DELETE' && call.url.includes('/storage/v1/object/'),
  );
  assert.ok(deletes.some((call) => call.url.endsWith('/garment-images')));
  const prefixes = deletes.flatMap((call) => JSON.parse(call.body).prefixes);
  assert.ok(prefixes.every((path) => path.startsWith('user-a/')));
  assert.ok(prefixes.includes('user-a/body.png'));
  assert.ok(prefixes.includes('user-a/last.png'));

  const tableCalls = backendResult.calls.filter((call) => call.url.includes('/rest/v1/'));
  assert.ok(tableCalls.every((call) => call.url.includes('user_id=eq.user-a')));
  assert.ok(tableCalls.some((call) => call.url.includes('/rest/v1/tryons')));
  const admin = backendResult.calls.find((call) => call.url.includes('/auth/v1/admin/users/'));
  assert.ok(admin && admin.url.endsWith('/auth/v1/admin/users/user-a'));
});

test('storage failures keep the account intact and are retryable', async () => {
  const backendResult = backend({ storageFail: true });
  const response = await handler(backendResult)(request());
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.error.retryable, true);
  assert.equal(
    backendResult.calls.some((call) => call.url.includes('/auth/v1/admin/users/')),
    false,
  );
});

test('database failures do not delete Auth and are retryable', async () => {
  const backendResult = backend({ dbFail: true });
  const response = await handler(backendResult)(request());
  const result = await response.json();
  assert.equal(response.status, 502);
  assert.equal(result.error.retryable, true);
  assert.equal(
    backendResult.calls.some((call) => call.url.includes('/auth/v1/admin/users/')),
    false,
  );
});

test('a repeated deletion is idempotent when Auth already removed the user', async () => {
  const backendResult = backend({ adminStatus: 404 });
  const response = await handler(backendResult)(request());
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.ok, true);
});

test('authentication and server configuration are required', async () => {
  let adminCalls = 0;
  const anonymous = createDeleteAccountHandler({
    url: 'https://project.supabase.co',
    publishableKey: 'public-key',
    serviceRoleKey: 'service-key',
    fetcher: async (url) => {
      if (url.includes('/admin/')) adminCalls += 1;
      return url.endsWith('/auth/v1/user') ? json({ message: 'unauthorized' }, 401) : json({});
    },
  });
  const missing = await anonymous(
    new Request('https://edge.example/delete-account', { method: 'POST', body: '{}' }),
  );
  assert.equal(missing.status, 401);
  assert.equal(adminCalls, 0);

  const misconfigured = handler(backend(), { serviceRoleKey: '' });
  const response = await misconfigured(request());
  const result = await response.json();
  assert.equal(response.status, 503);
  assert.equal(result.error.code, 'CONFIGURATION');
});

test('the shared demo cannot be deleted through the privileged endpoint', async () => {
  const calls = [];
  const response = await handler({
    fetcher: async (url) => {
      calls.push(url);
      if (url.endsWith('/auth/v1/user'))
        return json({ id: '00000000-0000-4000-8000-000000000001' });
      throw new Error('Demo must never reach an administrative operation');
    },
  })(request());
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'DEMO_READ_ONLY');
  assert.equal(calls.length, 1);
});

test('deletion recursively removes nested images without deleting folder placeholders', async () => {
  const result = backend();
  const original = result.fetcher;
  const deleted = [];
  result.fetcher = async (url, init) => {
    if (url.includes('/object/list/look-images')) {
      const { prefix } = JSON.parse(init.body);
      if (prefix === 'user-a/') return json([{ name: 'nested', id: null, metadata: null }]);
      if (prefix === 'user-a/nested/')
        return json([{ name: 'look.png', id: 'file', metadata: {} }]);
      throw new Error('Unexpected folder ' + prefix);
    }
    if (url.endsWith('/object/look-images') && init.method === 'DELETE') {
      deleted.push(...JSON.parse(init.body).prefixes);
    }
    return original(url, init);
  };
  const response = await handler(result)(request());
  assert.equal(response.status, 200);
  assert.deepEqual(deleted, ['user-a/nested/look.png']);
});
