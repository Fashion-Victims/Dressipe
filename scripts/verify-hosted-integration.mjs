// Explicit opt-in: creates two temporary identities and original fixture images, then removes them.
// Credentials stay in memory. No real photos, demo changes, emails or AI credits.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createLiveDomains } from '../src/integration/liveDomains.ts';
import { saveLookRoute } from '../src/features/tryon/saveLook.ts';

assert.ok(
  process.argv.includes('--hosted-dressipe'),
  'Pass --hosted-dressipe to allow temporary test data',
);
const project = 'lfzcvixuyobcpdpwbbem';
const base = `https://${project}.supabase.co`;
const origin = 'https://dressipe-fashion-victims--demo.expo.app';
const cli = (args) =>
  JSON.parse(
    execFileSync(resolve('node_modules/.bin/supabase'), args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 45000,
      env: { ...process.env, SUPABASE_TELEMETRY_DISABLED: '1', SUPABASE_NO_UPDATE_NOTIFIER: '1' },
    }),
  );
assert.ok(
  JSON.stringify(cli(['whoami', '--output-format', 'json'])).includes('es.fabileo@gmail.com'),
  'Use the personal Dressipe account',
);
const { secrets } = cli(['secrets', 'list', '--remote=' + project, '--output-format', 'json']);
const { keys } = cli([
  'projects',
  'api-keys',
  '--remote=' + project,
  '--reveal',
  '--output-format',
  'json',
]);
const anon = keys.find((k) => k.name === 'anon')?.api_key;
const admin = keys.find((k) => k.name === 'service_role')?.api_key;
assert.ok(anon && admin, 'Project keys unavailable');
const png = await readFile('assets/domain-d/inspiration.png');
const users = [],
  objects = [],
  checks = [];
async function request(path, token, method = 'GET', data, extra = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      apikey: anon,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      ...extra,
    },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(25000),
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, ok: response.ok, body };
}
async function api(...args) {
  const r = await request(...args);
  assert.ok(r.ok, `${args[2] || 'GET'} ${args[0].split('?')[0]} returned ${r.status}`);
  return r.body;
}
async function step(name, work) {
  try {
    await work();
    checks.push({ name, status: 'passed' });
    console.log('PASS ' + name);
  } catch (error) {
    checks.push({ name, status: 'failed', message: error.message });
    throw error;
  }
}
async function signup() {
  const credentials = {
    email: `integration-${randomUUID()}@dressipe.test`,
    password: 'Test-' + randomUUID(),
  };
  const created = await api('/auth/v1/admin/users', admin, 'POST', {
    ...credentials,
    email_confirm: true,
  });
  const user = { id: created.id, token: null };
  users.push(user);
  user.token = (
    await api('/auth/v1/token?grant_type=password', anon, 'POST', credentials)
  ).access_token;
  assert.ok(user.token, 'Temporary session missing');
  return user;
}
async function upload(user, bucket, nested = false) {
  const path = `${user.id}/${nested ? 'integration/nested/' : ''}${randomUUID()}.png`;
  const response = await fetch(base + '/storage/v1/object/' + bucket + '/' + path, {
    method: 'POST',
    headers: { apikey: anon, Authorization: 'Bearer ' + user.token, 'Content-Type': 'image/png' },
    body: png,
    signal: AbortSignal.timeout(15000),
  });
  assert.ok(response.ok, 'Fixture upload failed: ' + response.status);
  const asset = { bucket, path };
  objects.push(asset);
  return asset;
}
const functions = [
  'check-body-photo',
  'tag-garment',
  'delete-account',
  'domain-d',
  'analyze-pin',
  'tryon',
  'suggest-outfits',
];
let failure;
try {
  const a = await signup(),
    b = await signup();
  const aAssets = [],
    bAssets = [];
  await step('Private fixture images in all five buckets, including nested paths', async () => {
    for (const bucket of [
      'body-photos',
      'tryon-images',
      'garment-images',
      'inspiration-images',
      'look-images',
    ]) {
      aAssets.push(await upload(a, bucket, true));
      bAssets.push(await upload(b, bucket));
    }
  });
  await step('New profile migration persists favourite colours with user isolation', async () => {
    await api('/rest/v1/profiles?user_id=eq.' + a.id, a.token, 'PATCH', {
      favorite_colors: ['sage'],
      style_tags: ['casual'],
    });
    const own = await api(
      '/rest/v1/profiles?user_id=eq.' + a.id + '&select=favorite_colors',
      a.token,
    );
    assert.deepEqual(own[0].favorite_colors, ['sage']);
    assert.deepEqual(await api('/rest/v1/profiles?user_id=eq.' + a.id, b.token), []);
  });
  let garment, outfit, look, bTryon;
  await step('Hosted A/B/C/D circuit: garment, outfit, saved look, wear and history', async () => {
    const asset = aAssets.find((x) => x.bucket === 'garment-images');
    garment = (
      await api(
        '/rest/v1/garments',
        a.token,
        'POST',
        {
          user_id: a.id,
          image_path: asset.path,
          category: 'top',
          colors: ['white'],
          status: 'ready',
        },
        { Prefer: 'return=representation' },
      )
    )[0];
    outfit = await api('/rest/v1/rpc/c_save_outfit', a.token, 'POST', {
      p_id: randomUUID(),
      p_occasion: 'Casual',
      p_explanation: 'Temporary integration fixture',
      p_garment_ids: [garment.id],
    });
    const payload = {
      p_name: 'Integration',
      p_garment_ids: [garment.id],
      p_assets: [aAssets.find((x) => x.bucket === 'look-images')],
      p_key: randomUUID(),
    };
    look = await api('/rest/v1/rpc/d_save_look', a.token, 'POST', payload);
    assert.equal((await api('/rest/v1/rpc/d_save_look', a.token, 'POST', payload)).id, look.id);
    assert.ok(
      !(
        await request('/rest/v1/rpc/d_save_look', a.token, 'POST', {
          ...payload,
          p_name: 'Conflict',
        })
      ).ok,
    );
    const wear = { p_outfit_id: outfit.id, p_key: randomUUID() };
    await api('/rest/v1/rpc/c_mark_outfit_worn', a.token, 'POST', wear);
    assert.equal(
      (await api('/rest/v1/rpc/c_mark_outfit_worn', a.token, 'POST', wear)).replayed,
      true,
    );
    assert.equal(
      (await api('/rest/v1/outfits?id=eq.' + outfit.id + '&select=worn_count', a.token))[0]
        .worn_count,
      1,
    );
    assert.equal(
      (await api('/rest/v1/wear_event_items?garment_id=eq.' + garment.id, a.token)).length,
      1,
    );
    for (const [table, id] of [
      ['garments', garment.id],
      ['outfits', outfit.id],
      ['looks', look.id],
    ]) {
      assert.deepEqual(await api(`/rest/v1/${table}?id=eq.${id}`, b.token), []);
      const patched = await request(
        `/rest/v1/${table}?id=eq.${id}`,
        b.token,
        'PATCH',
        { user_id: b.id },
        { Prefer: 'return=representation' },
      );
      assert.ok(
        patched.status === 403 ||
          (patched.ok && Array.isArray(patched.body) && patched.body.length === 0),
        'Foreign update was not denied',
      );
    }
  });
  await step(
    'Atomic outfit replacement keeps wear history and rejects foreign garments',
    async () => {
      const replacement = (
        await api(
          '/rest/v1/garments',
          a.token,
          'POST',
          {
            user_id: a.id,
            image_path: aAssets.find((x) => x.bucket === 'garment-images').path,
            category: 'dress',
            colors: ['white'],
            status: 'ready',
          },
          { Prefer: 'return=representation' },
        )
      )[0];
      const replace = {
        p_outfit_id: outfit.id,
        p_from_garment_id: garment.id,
        p_to_garment_id: replacement.id,
      };
      assert.ok(!(await request('/rest/v1/rpc/c_replace_garment', b.token, 'POST', replace)).ok);
      const changed = await api('/rest/v1/rpc/c_replace_garment', a.token, 'POST', replace);
      assert.deepEqual(changed.garmentIds, [replacement.id]);
      assert.equal(
        (await api('/rest/v1/wear_event_items?garment_id=eq.' + garment.id, a.token)).length,
        1,
      );
      assert.deepEqual(
        await api('/rest/v1/wear_event_items?garment_id=eq.' + replacement.id, a.token),
        [],
      );
      await api('/rest/v1/rpc/c_replace_garment', a.token, 'POST', {
        ...replace,
        p_from_garment_id: replacement.id,
        p_to_garment_id: garment.id,
      });
    },
  );
  await step(
    'Hosted tryons RLS and A/B/C/D session handoff save a private try-on image',
    async () => {
      const otherGarment = (
        await api(
          '/rest/v1/garments',
          b.token,
          'POST',
          {
            user_id: b.id,
            image_path: bAssets.find((x) => x.bucket === 'garment-images').path,
            category: 'top',
            colors: ['white'],
            status: 'ready',
          },
          { Prefer: 'return=representation' },
        )
      )[0];
      let aTryon;
      for (const [user, g, assets] of [
        [a, garment, aAssets],
        [b, otherGarment, bAssets],
      ]) {
        // Fixtures reserved directly in SQL with live=false. Never POST to Clothsy, even if a key is added during the run.
        const payload = {
          p_user_id: user.id,
          p_idempotency_key: randomUUID(),
          p_garment_ids: [g.id],
          p_outfit_id: user === a ? outfit.id : null,
          p_body_photo_path: assets.find((x) => x.bucket === 'body-photos').path,
          p_live: false,
        };
        const row = (await api('/rest/v1/rpc/a_start_tryons', admin, 'POST', payload))[0];
        assert.equal(
          (await api('/rest/v1/rpc/a_start_tryons', admin, 'POST', payload))[0].id,
          row.id,
        );
        await api('/rest/v1/tryons?id=eq.' + row.id, admin, 'PATCH', {
          status: 'ready',
          image_path: assets.find((x) => x.bucket === 'tryon-images').path,
        });
        if (user === a) aTryon = row;
        else bTryon = row;
        assert.equal((await api('/rest/v1/tryons?id=eq.' + row.id, user.token)).length, 1);
        assert.deepEqual(
          await api('/rest/v1/tryons?id=eq.' + row.id, user === a ? b.token : a.token),
          [],
        );
        const denied = await request(
          '/rest/v1/tryons?id=eq.' + row.id,
          user.token,
          'PATCH',
          { live: true },
          { Prefer: 'return=representation' },
        );
        assert.ok(
          denied.status === 403 || (denied.ok && Array.isArray(denied.body) && !denied.body.length),
        );
      }
      const current = {
        userId: a.id,
        accessToken: a.token,
        email: 'temporary@dressipe.test',
        isDemo: false,
      };
      const bridge = createLiveDomains({
        url: base,
        publishableKey: anon,
        session: current,
        account: { getSession: async () => current },
      });
      assert.ok((await bridge.runtime.wardrobe.listGarments()).some((g) => g.id === garment.id));
      const path = aAssets.find((x) => x.bucket === 'tryon-images').path;
      const route = saveLookRoute(
        [{ id: aTryon.id, userId: a.id, garmentId: garment.id, status: 'ready', imagePath: path }],
        outfit.id,
      );
      const saved = await bridge.runtime.domain.saveLook({
        ...JSON.parse(route.params.request),
        name: 'Temporary try-on',
        idempotencyKey: randomUUID(),
      });
      assert.equal(saved.userId, a.id);
      assert.ok(saved.assets.some((x) => x.bucket === 'tryon-images' && x.path === path));
      const read = await api('/functions/v1/tryon?id=' + aTryon.id, a.token);
      assert.equal(read.tryon?.status, 'ready');
      assert.ok(!(await request('/functions/v1/tryon?id=' + aTryon.id, b.token)).ok);
    },
  );
  await step(
    'New deployed functions authenticate and allow only the published web origin',
    async () => {
      for (const name of functions) {
        const path = '/functions/v1/' + name;
        assert.equal((await request(path, 'invalid', 'POST', {})).status, 401);
        const allowed = await fetch(base + path, {
          method: 'OPTIONS',
          headers: { Origin: origin },
          signal: AbortSignal.timeout(15000),
        });
        assert.equal(allowed.status, 204);
        assert.equal(allowed.headers.get('access-control-allow-origin'), origin);
        const denied = await request(
          path,
          a.token,
          'POST',
          {},
          { Origin: 'https://untrusted.example' },
        );
        assert.equal(denied.status, 403);
      }
    },
  );
  for (const [name, secret, body] of [
    [
      'check-body-photo',
      'A_AI_API_KEY',
      { imageBase64: png.toString('base64'), mimeType: 'image/png' },
    ],
    ['tag-garment', 'B_AI_API_KEY', { garmentId: garment.id }],
  ]) {
    if (secrets.some((s) => s.name === secret)) {
      checks.push({
        name: name + ' provider',
        status: 'not-run',
        reason: 'Provider configured; this check does not consume AI credits',
      });
    } else
      await step(
        name + ' explicitly reports unconfigured AI without consuming credits',
        async () => {
          const result = await request('/functions/v1/' + name, a.token, 'POST', body, {
            Origin: origin,
          });
          assert.equal(result.body?.error?.code, 'AI_NOT_CONFIGURED');
        },
      );
  }
  await step('Delete-account removes owned nested images, domain rows and Auth only', async () => {
    const deleted = await api(
      '/functions/v1/delete-account',
      a.token,
      'POST',
      { userId: b.id },
      { Origin: origin },
    );
    assert.equal(deleted.data?.deleted, true);
    for (const table of [
      'profiles',
      'garments',
      'outfits',
      'looks',
      'inspirations',
      'wear_events',
      'tryons',
    ]) {
      assert.deepEqual(await api(`/rest/v1/${table}?user_id=eq.${a.id}`, admin), []);
    }
    assert.deepEqual(await api('/rest/v1/wear_event_items?garment_id=eq.' + garment.id, admin), []);
    assert.equal((await request('/auth/v1/admin/users/' + a.id, admin)).status, 404);
    assert.equal((await api('/auth/v1/user', b.token)).id, b.id);
    assert.equal((await api('/rest/v1/tryons?id=eq.' + bTryon.id, b.token)).length, 1);
    for (const asset of aAssets) {
      const signed = await request(
        `/storage/v1/object/sign/${asset.bucket}/${asset.path}`,
        admin,
        'POST',
        { expiresIn: 60 },
      );
      assert.ok(!signed.ok, 'Deleted nested object still exists');
    }
    for (const asset of bAssets) {
      const signed = await api(
        `/storage/v1/object/sign/${asset.bucket}/${asset.path}`,
        b.token,
        'POST',
        { expiresIn: 60 },
      );
      assert.ok(signed.signedURL, 'Another user lost their image');
    }
    const retry = await request('/functions/v1/delete-account', a.token, 'POST', {});
    assert.equal(retry.status, 401);
  });
} catch (error) {
  failure = error;
} finally {
  const errors = [];
  for (const asset of objects) {
    const r = await request('/storage/v1/object/' + asset.bucket, admin, 'DELETE', {
      prefixes: [asset.path],
    }).catch(() => null);
    if (!r || (!r.ok && r.status !== 404)) errors.push('Temporary storage cleanup failed');
  }
  for (const user of users) {
    const r = await request('/auth/v1/admin/users/' + user.id, admin, 'DELETE').catch(() => null);
    if (!r || (!r.ok && r.status !== 404)) errors.push('Temporary identity cleanup failed');
  }
  checks.push({
    name: 'Temporary users and images removed',
    status: errors.length ? 'failed' : 'passed',
  });
  failure ||= errors.length ? new Error(errors[0]) : null;
  const files = [
    'supabase/functions/_shared/a-delete-account-handler.mjs',
    'supabase/functions/_shared/a-body-check-handler.mjs',
    'supabase/functions/_shared/b-tag-handler.mjs',
    'supabase/functions/_shared/a-tryon-handler.mjs',
    'src/integration/liveDomains.ts',
  ];
  const sourceHashes = Object.fromEntries(
    await Promise.all(
      files.map(async (file) => [
        file,
        createHash('sha256')
          .update(await readFile(file))
          .digest('hex'),
      ]),
    ),
  );
  await mkdir('integration-evidence', { recursive: true });
  await writeFile(
    'integration-evidence/hosted.json',
    JSON.stringify(
      {
        project,
        recordedAt: new Date().toISOString(),
        temporaryData: true,
        aiCreditsUsed: 0,
        sourceHashes,
        checks,
      },
      null,
      2,
    ) + '\n',
  );
}
if (failure) {
  console.error(failure.message);
  process.exitCode = 1;
}
