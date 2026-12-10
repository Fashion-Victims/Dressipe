// Real Auth -> Edge -> PostgREST/RPC/Storage in the team's fixed hosted project.
// Requires an explicit flag and an authenticated Supabase CLI. Creates and removes temporary data.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRemoteDomainD } from '../../../src/features/lookbook/api.ts';
import { publishLookbookPort } from '../../../src/contracts/lookbook/ports.ts';
import { createAnalyzePinClient } from '../../../src/contracts/lookbook/analyzePinClient.ts';

const cli = resolve('node_modules/.bin/supabase');
const cliJson = args => JSON.parse(execFileSync(cli, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 45000, killSignal: 'SIGKILL' }));
assert.ok(process.argv.includes('--hosted-dressipe'), 'Explicit --hosted-dressipe is required; temporary test data will be created and removed');
const project = 'lfzcvixuyobcpdpwbbem';
let status;
{
  const { secrets } = cliJson(['secrets', 'list', '--remote=' + project, '--output-format', 'json']);
  assert.ok(!secrets.some(s => s.name === 'D_AI_API_KEY'), 'This smoke test requires vision to be unconfigured: no AI credits may be consumed');
  const { keys } = cliJson(['projects', 'api-keys', '--remote=' + project, '--reveal', '--output-format', 'json']);
  status = { API_URL: 'https://' + project + '.supabase.co', ANON_KEY: keys.find(k => k.name === 'anon')?.api_key, SERVICE_ROLE_KEY: keys.find(k => k.name === 'service_role')?.api_key };
}
const base = status.API_URL?.replace(/\/$/, '');
assert.equal(base, 'https://' + project + '.supabase.co', 'Unexpected Supabase target');
const key = status.ANON_KEY;
const admin = status.SERVICE_ROLE_KEY;
assert.ok(key && admin, 'The authenticated CLI must provide project API keys');
const png = await readFile('assets/domain-d/inspiration.png');
const users = []; const objects = []; const checks = [];
const headers = (token, extra = {}) => ({ apikey: key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...extra });
async function http(path, token, method = 'GET', data, extra = {}) {
  const response = await fetch(base + path, { method, headers: headers(token, extra), body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(15000) });
  const body = await response.json().catch(() => null);
  assert.ok(response.ok, 'Project API ' + method + ' ' + path.split('?')[0] + ' returned ' + response.status);
  return body;
}
async function signup() {
  const credentials = { email: 'd-runtime-' + randomUUID() + '@dressipe.test', password: 'Test-' + randomUUID() };
  const created = await http('/auth/v1/admin/users', admin, 'POST', { ...credentials, email_confirm: true });
  const user = { userId: created.id, accessToken: '' }; users.push(user);
  const session = await http('/auth/v1/token?grant_type=password', key, 'POST', credentials);
  assert.ok(session.access_token, 'Test login must return a session'); user.accessToken = session.access_token; return user;
}
async function upload(user, bucket) {
  const path = user.userId + '/' + randomUUID() + '.png';
  const response = await fetch(base + '/storage/v1/object/' + bucket + '/' + path, { method: 'POST', headers: headers(user.accessToken, { 'Content-Type': 'image/png' }), body: png, signal: AbortSignal.timeout(15000) });
  assert.ok(response.ok, 'Private fixture upload failed: ' + response.status);
  objects.push({ user, bucket, path }); return { bucket, path };
}
async function check(name, run) {
  try { await run(); checks.push({ name, status: 'passed' }); console.log('PASS ' + name); }
  catch (error) { checks.push({ name, status: 'failed', message: error.message }); throw error; }
}
let failure;
try {
  const a = await signup(); const b = await signup();
  const aAsset = await upload(a, 'look-images');
  const inspirationAsset = await upload(a, 'inspiration-images');
  async function garment(user) {
    return (await http('/rest/v1/garments', user.accessToken, 'POST', { user_id: user.userId, image_path: user.userId + '/test.png', category: 'top', colors: ['white'], status: 'ready' }, { Prefer: 'return=representation' }))[0];
  }
  const aGarment = await garment(a); const bGarment = await garment(b);
  const da = createRemoteDomainD({ url: base, publishableKey: key, session: a });
  const db = createRemoteDomainD({ url: base, publishableKey: key, session: b });
  const port = publishLookbookPort(da);
  await check('Edge entrypoint starts with verified Auth', async () => {
    for (let attempt = 0; attempt < 30; attempt++) {
      const r = await fetch(base + '/functions/v1/domain-d', { headers: headers(a.accessToken), signal: AbortSignal.timeout(5000) }).catch(() => null);
      if (r?.status === 405 && (await r.json()).error?.code === 'METHOD') return;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    throw new Error('D Edge entrypoint did not become ready');
  });
  let saved;
  const request = { name: 'Runtime test', garmentIds: [aGarment.id], imagePaths: [aAsset.path], assets: [aAsset], idempotencyKey: randomUUID() };
  await check('Public producer/consumer persists a real look idempotently', async () => {
    const first = await port.saveLook(request); assert.ok(first.ok, 'saveLook did not return Result.ok: ' + first.error?.code + ' / ' + first.error?.message); saved = first.data;
    const second = await port.saveLook(request); assert.ok(second.ok); assert.equal(second.data.id, saved.id);
    assert.equal((await da.listLooks()).length, 1); assert.equal((await da.getLook(saved.id)).userId, a.userId);
    const conflict = await port.saveLook({ ...request, name: 'Changed payload' }); assert.equal(conflict.error?.code, 'IDEMPOTENCY_CONFLICT');
  });
  await check('A second real identity cannot read, sign or reuse the first identity data', async () => {
    assert.deepEqual(await db.listLooks(), []);
    await assert.rejects(() => db.getLook(saved.id), e => e.code === 'NOT_FOUND');
    await assert.rejects(() => db.resolveAsset(aAsset), e => e.code === 'FORBIDDEN_ASSET');
    await assert.rejects(() => da.saveLook({ ...request, garmentIds: [bGarment.id], idempotencyKey: randomUUID() }), e => e.code === 'INVALID_GARMENTS');
  });
  await check('Private image signs and downloads through the client project URL', async () => {
    const signed = await da.resolveAsset(aAsset);
    assert.ok(new URL(signed).origin === base, 'Signed image must be reachable through the configured project origin');
    const response = await fetch(signed, { signal: AbortSignal.timeout(10000) });
    assert.ok(response.ok, 'Signed private image was not readable');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    const publicResponse = await fetch(base + '/storage/v1/object/public/' + aAsset.bucket + '/' + aAsset.path);
    assert.ok(!publicResponse.ok, 'Private fixture unexpectedly has a public URL');
  });
  await check('Server matching reads owned garments and reports the rules fallback', async () => {
    const row = (await http('/rest/v1/inspirations', a.accessToken, 'POST', { user_id: a.userId, asset: inspirationAsset, pieces: [{ category: 'top', colors: ['white'], description: 'White top' }, { category: 'bottom', colors: ['blue'], description: 'Blue trousers' }] }, { Prefer: 'return=representation' }))[0];
    const inspiration = await da.getInspiration(row.id);
    const match = await da.matchInspiration(inspiration, []);
    assert.equal(match.mode, 'rules'); assert.equal(match.matches[0].garmentId, aGarment.id); assert.equal(match.matches[1].garmentId, null);
  });
  await check('Unconfigured live vision fails explicitly without consuming AI credits', async () => {
    await assert.rejects(() => da.analyzeInspiration({ image: { base64: png.toString('base64'), mimeType: 'image/png' } }), e => e.code === 'AI_NOT_CONFIGURED');
    const analyzePin = createAnalyzePinClient({ url: base, publishableKey: key, session: a });
    await assert.rejects(() => analyzePin.analyze({ image: { base64: png.toString('base64'), mimeType: 'image/png' } }), e => e.code === 'AI_NOT_CONFIGURED');
  });
  await check('Deployed HTTPS import validates DNS and TLS before the explicit AI fallback', async () => {
    const publicFixture = 'https://dressipe-fashion-victims--demo.expo.app/assets/assets/domain-d/inspiration.4006ca1e8568aca3d71d86a8bfc4e61d.png';
    await assert.rejects(() => da.analyzeInspiration({ url: publicFixture }), e => e.code === 'AI_NOT_CONFIGURED');
    const analyzePin = createAnalyzePinClient({ url: base, publishableKey: key, session: a });
    await assert.rejects(() => analyzePin.analyze({ url: publicFixture }), e => e.code === 'AI_NOT_CONFIGURED');
    const signed = await da.resolveAsset(aAsset);
    await assert.rejects(() => da.analyzeInspiration({ url: signed }), e => e.code === 'AI_NOT_CONFIGURED');
  });
  await check('Invalid credentials remain an authentication failure at the public boundary', async () => {
    const invalid = createRemoteDomainD({ url: base, publishableKey: key, session: { ...a, accessToken: 'invalid' } });
    const result = await publishLookbookPort(invalid).listLooks(); assert.equal(result.error?.code, 'AUTH_REQUIRED');
  });
} catch (error) { failure = error; }
finally {
  const cleanupErrors = [];
  for (const { user, bucket, path } of objects) await http('/storage/v1/object/' + bucket, user.accessToken, 'DELETE', { prefixes: [path] }).catch(e => cleanupErrors.push(e.message));
  for (const user of users) await http('/auth/v1/admin/users/' + user.userId, admin, 'DELETE').catch(e => cleanupErrors.push(e.message));
  checks.push({ name: 'Temporary users and images removed', status: cleanupErrors.length ? 'failed' : 'passed', ...(cleanupErrors.length ? { errors: cleanupErrors } : {}) });
  if (cleanupErrors.length && !failure) failure = new Error('Test cleanup incomplete');
  await mkdir('test-results/domain-d-runtime', { recursive: true });
  await writeFile('test-results/domain-d-runtime/hosted.json', JSON.stringify({ environment: project, recordedAt: new Date().toISOString(), temporaryData: true, aiProvider: 'not configured; no credits used', checks }, null, 2));
}
if (failure) {
  console.error(failure.message);
  process.exitCode = 1;
}
