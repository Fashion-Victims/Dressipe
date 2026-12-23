// US-17.2 (#76): the block A demo package stays in sync with the fixtures and the media rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseCity, parseProfile } from '../../src/contracts/account/index.ts';
import { canTryOn, parseTryon } from '../../src/contracts/tryon/index.ts';
import {
  DEMO_USER,
  completeProfile,
  demoConsent,
  demoSession,
  emptyProfile,
  fixtureCities,
  profileStates,
} from '../../src/features/account/fixtures.ts';
import {
  fixtureGarments,
  fixtureOutfits,
  readyTryons,
  tryonStates,
} from '../../src/features/tryon/fixtures.ts';

const dir = fileURLToPath(new URL('../../docs/project/evidence/domain-a/', import.meta.url));
const SEED_FILE = dir + 'demo-account.seed.json';
const read = (file) => JSON.parse(readFileSync(dir + file, 'utf8'));
const plain = (value) => JSON.parse(JSON.stringify(value));

/** The seed is a JSON copy of the A fixtures: no token, only the demo user's rows. */
function buildSeed() {
  const { accessToken: _token, ...account } = demoSession;
  return plain({
    domain: 'A',
    contractVersion: 'v1.1',
    userId: DEMO_USER,
    note:
      'Contract-format demo seed for block A (US-17.2), copied from src/features/account/fixtures.ts ' +
      'and src/features/tryon/fixtures.ts. Do not edit by hand: after changing a fixture run ' +
      "UPDATE_SEED=1 npm run test:domain-a. No real credentials. Garments and outfits are A's own " +
      'copies, not B/C seeds. Map snake_case in the Supabase adapter; UUID-typed id columns need a ' +
      'stable UUID mapping at import time.',
    account,
    consent: demoConsent,
    profiles: { complete: completeProfile, empty: emptyProfile },
    cities: fixtureCities,
    garments: fixtureGarments.filter((garment) => garment.userId === DEMO_USER),
    outfits: fixtureOutfits,
    tryons: readyTryons,
    states: { profile: profileStates, tryon: tryonStates },
  });
}

// UPDATE_SEED=1 npm run test:domain-a rewrites the seed from the fixtures before checking it.
if (process.env.UPDATE_SEED === '1') {
  const prettier = await import('prettier');
  const options = (await prettier.resolveConfig(SEED_FILE)) ?? {};
  const json = JSON.stringify(buildSeed(), null, 2);
  writeFileSync(SEED_FILE, await prettier.format(json, { ...options, parser: 'json' }));
}
const seed = read('demo-account.seed.json');
const manifest = read('media-manifest.json');

test('the A seed is the same data as the fixtures (UPDATE_SEED=1 regenerates it)', () => {
  assert.ok(demoSession.accessToken, 'the fixture session has a token the seed must leave out');
  assert.deepEqual(
    seed,
    buildSeed(),
    'demo-account.seed.json is out of date: run UPDATE_SEED=1 npm run test:domain-a',
  );
});

test('the A seed passes the v1.1 contract parsers and only holds the demo user', () => {
  assert.deepEqual(parseProfile(seed.profiles.complete, DEMO_USER), seed.profiles.complete);
  assert.deepEqual(parseProfile(seed.profiles.empty, DEMO_USER), seed.profiles.empty);
  for (const city of seed.cities) assert.deepEqual(parseCity(city), city);
  for (const tryon of seed.tryons) assert.deepEqual(parseTryon(tryon, DEMO_USER), tryon);
  for (const row of [...seed.garments, ...seed.outfits, ...seed.tryons]) {
    assert.equal(row.userId, DEMO_USER);
  }
  assert.ok(seed.garments.some((garment) => canTryOn(garment, DEMO_USER)));
  assert.ok(
    seed.garments.some((garment) => !canTryOn(garment, DEMO_USER)),
    'keeps a garment that cannot be tried on',
  );
  assert.ok(
    seed.tryons.some((tryon) => tryon.status === 'rejected'),
    'keeps the rejected state',
  );
  assert.equal(seed.profiles.complete.consent.adultConfirmed, true);
});

test('the A seed holds no tokens, secrets or personal emails', () => {
  const { note, ...data } = seed;
  assert.ok(note);
  const text = JSON.stringify(data);
  assert.doesNotMatch(text, /token|secret|password|apikey|api_key|sk-/i);
  const emails = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
  assert.deepEqual([...new Set(emails)], ['demo@dressipe.app']);
});

test('the A media manifest lists every capture and clip and passes the release media check', () => {
  const files = readdirSync(dir)
    .filter((file) => /\.(png|mp4|webm)$/i.test(file))
    .sort();
  assert.deepEqual(manifest.media.map((item) => item.file).sort(), files);
  for (const item of manifest.media) {
    assert.equal(item.domain, 'A');
    assert.ok([1, 2, 3, 12, 16].includes(item.screenId), item.file);
    assert.equal(item.mode, 'fixture', 'real media are added only with consent and provenance');
  }
  for (const state of [
    'reset-request',
    'reset-sent',
    'reset-done',
    'confirm-expired',
    'confirm-resent',
  ]) {
    assert.ok(files.includes('screen-1-' + state + '.png'), 'confirmation/recovery: ' + state);
  }
  assert.ok(files.includes('screen-16-profile.png'));
  assert.ok(files.includes('walkthrough-a.webm'));
  const check = spawnSync(
    process.execPath,
    ['scripts/release/check-media.mjs', dir + 'media-manifest.json'],
    { encoding: 'utf8' },
  );
  assert.equal(check.status, 0, check.stderr);
});
