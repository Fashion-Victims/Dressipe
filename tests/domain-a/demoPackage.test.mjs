// US-17.2 (#76): the block A demo package stays in sync with the fixtures and the media rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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
const read = (file) => JSON.parse(readFileSync(dir + file, 'utf8'));
const seed = read('demo-account.seed.json');
const manifest = read('media-manifest.json');
const plain = (value) => JSON.parse(JSON.stringify(value));

test('the A seed is the same data as the fixtures (regenerate it if a fixture changes)', () => {
  assert.equal(seed.domain, 'A');
  assert.equal(seed.contractVersion, 'v1.1');
  assert.equal(seed.userId, DEMO_USER);
  const { accessToken, ...account } = demoSession;
  assert.ok(accessToken);
  assert.deepEqual(seed.account, plain(account));
  assert.deepEqual(seed.consent, plain(demoConsent));
  assert.deepEqual(seed.profiles, plain({ complete: completeProfile, empty: emptyProfile }));
  assert.deepEqual(seed.cities, plain(fixtureCities));
  assert.deepEqual(
    seed.garments,
    plain(fixtureGarments.filter((garment) => garment.userId === DEMO_USER)),
  );
  assert.deepEqual(seed.outfits, plain(fixtureOutfits));
  assert.deepEqual(seed.tryons, plain(readyTryons));
  assert.deepEqual(seed.states, plain({ profile: profileStates, tryon: tryonStates }));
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
