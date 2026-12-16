// US-01.2 (#11): static checks for the Supabase setup of block A. The pgTAP test
// supabase/tests/a_profiles_rls.test.sql proves the policies against a real database
// (`npm run test:rls`, needs Docker and the Supabase CLI).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTH_CALLBACK_PATH, RESET_PASSWORD_PATH } from '../../src/contracts/account/index.ts';
import { LIVE_DEMO_CREDENTIALS, createSupabaseAccount } from '../../src/features/account/api.ts';
import { createMemorySessionStore } from '../../src/features/account/sessionStoreCore.ts';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261211100000_a_profiles_demo_readonly.sql');
const rlsTest = read('supabase/tests/a_profiles_rls.test.sql');
const seed = read('supabase/seed.sql');
const config = read('supabase/config.jsonc');

test('the demo profile is read-only: restrictive insert, update and delete on profiles', () => {
  for (const action of ['insert', 'update', 'delete']) {
    const policy = new RegExp(
      'create policy demo_readonly_' +
        action +
        '\\s+on public\\.profiles\\s+as restrictive\\s+for ' +
        action +
        '\\s+to authenticated',
    );
    assert.match(migration, policy, action);
  }
  assert.equal(migration.match(/not public\.is_demo_user\(\(select auth\.uid\(\)\)\)/g).length, 4);
  assert.doesNotMatch(migration, /service_role|disable row level security/i);
});

test('the pgTAP profile test plans exactly the assertions it runs', () => {
  const planned = Number(rlsTest.match(/select plan\((\d+)\)/)[1]);
  const run = rlsTest.match(/^select (is|ok|throws_ok)\(/gm).length;
  assert.equal(run, planned);
  assert.match(rlsTest, /La demo no puede editar su perfil/);
  assert.match(rlsTest, /A solo ve su propio perfil/);
});

test('tryons: the app only reads, the Edge Function starts try-ons under a hard 90 cap', () => {
  const sql = read('supabase/migrations/20261214120000_a_tryons.sql');
  const pg = read('supabase/tests/a_tryons_rls.test.sql');
  assert.match(sql, /alter table public\.tryons enable row level security/);
  assert.match(sql, /grant select on public\.tryons to authenticated;/);
  assert.doesNotMatch(sql, /for (insert|update|delete) to authenticated/);
  assert.match(sql, /least\(greatest\(coalesce\(p_global_cap, 90\), 0\), 90\)/);
  assert.match(sql, /garment_id uuid not null references public\.garments\(id\) on delete cascade/);
  assert.match(sql, /from public, anon, authenticated;/);
  const planned = Number(pg.match(/select plan\((\d+)\)/)[1]);
  assert.equal(pg.match(/^select (is|ok|throws_ok)\(/gm).length, planned);
});

test('Supabase allows the auth e-mail redirects for web, Expo Go and the app scheme', () => {
  const list = JSON.parse(
    config
      .match(/"additional_redirect_urls": (\[[^\]]*\])/)[1]
      .replace(/\/\/[^\n"]*$/gm, '')
      .replace(/,\s*\]/, ']'),
  );
  for (const path of [AUTH_CALLBACK_PATH, RESET_PASSWORD_PATH]) {
    for (const origin of ['http://localhost:8081', 'http://127.0.0.1:8081']) {
      assert.ok(list.includes(origin + path), origin + path);
    }
    assert.ok(list.includes('exp://127.0.0.1:8081/--' + path), 'Expo Go ' + path);
    assert.ok(list.includes('dressipe:/' + path), 'scheme ' + path);
  }
});

test('the live demo button signs in with the seeded read-only account', async () => {
  assert.ok(seed.includes("'" + LIVE_DEMO_CREDENTIALS.email + "'"));
  assert.ok(seed.includes("crypt('" + LIVE_DEMO_CREDENTIALS.password + "'"));

  const bodies = [];
  const account = createSupabaseAccount({
    url: 'https://demo-project.supabase.co',
    publishableKey: 'sb_publishable_test',
    sessionStore: createMemorySessionStore(),
    demoCredentials: { email: 'demo@hosted.example', password: 'hosted-demo' },
    fetcher: async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return new Response(
        JSON.stringify({
          access_token: 'at',
          refresh_token: 'rt',
          expires_in: 3600,
          user: { id: 'demo-id', email: 'demo@hosted.example' },
        }),
        { status: 200 },
      );
    },
  });
  const session = await account.signInDemo();
  assert.equal(session.isDemo, true);
  assert.deepEqual(bodies, [{ email: 'demo@hosted.example', password: 'hosted-demo' }]);
});
