import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = new URL('../../scripts/verify-supabase.mjs', import.meta.url);
const scriptPath = fileURLToPath(script);
const source = readFileSync(script, 'utf8');
const run = (env) =>
  spawnSync(process.execPath, [scriptPath], {
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 20000,
  });

test('the live verifier requires explicit write and history opt-ins', () => {
  assert.match(source, /VERIFY_ALLOW_WRITES/);
  assert.match(source, /VERIFY_WRITE_HISTORY/);
  assert.match(source, /c_mark_outfit_worn/);
  assert.match(source, /d_save_look/);
  assert.match(source, /garment-images/);
  assert.match(source, /look-images/);
  assert.doesNotMatch(source, /service_role/i);
});

test('the live verifier refuses to run without project settings', () => {
  const result = run({
    EXPO_PUBLIC_SUPABASE_URL: '',
    SUPABASE_URL: '',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
    SUPABASE_ANON_KEY: '',
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /EXPO_PUBLIC_SUPABASE_URL/);
});

test('the live verifier refuses writes without two test users', () => {
  const result = run({
    EXPO_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'public-key',
    SUPABASE_TEST_EMAIL_A: '',
    SUPABASE_TEST_PASSWORD_A: '',
    SUPABASE_TEST_EMAIL_B: '',
    SUPABASE_TEST_PASSWORD_B: '',
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /SUPABASE_TEST_EMAIL_A/);
});
