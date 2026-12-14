import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import { createFakeGarments, createFakeProfile } from '../../src/features/outfits/doubles.ts';
import {
  DEMO_BOTTOM_ID,
  DEMO_OUTFIT_ID,
  DEMO_TOP_ID,
} from '../../src/features/outfits/fixtures.ts';
import {
  requestTryonForOutfit,
  saveOutfitAsLook,
  suggestForProfile,
} from '../../src/features/outfits/handoff.ts';
import { createIsolatedOutfitsHarness } from '../../src/features/outfits/harness.ts';

test('isolated harness wires producer C with consumer doubles A, B and D', async () => {
  const harness = createIsolatedOutfitsHarness();
  const suggestions = await suggestForProfile(harness.outfits, harness.profile, 'Casual', 2);
  assert.ok(suggestions.length > 0);
  assert.ok(suggestions.length <= 2);
  for (const id of suggestions[0].garmentIds) {
    const garment = await harness.garments.getGarment(id);
    assert.equal(garment.ok, true);
    assert.equal(garment.data.userId, 'demo-user-001');
    assert.equal(garment.data.status, 'ready');
  }

  const outfit = await harness.outfits.getOutfit(DEMO_OUTFIT_ID);
  assert.deepEqual(await requestTryonForOutfit(outfit, harness.tryon), { requested: true });
  assert.equal(harness.tryon.received.length, 1);
  assert.deepEqual(harness.tryon.received[0], {
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID],
  });

  assert.deepEqual(
    await saveOutfitAsLook(
      outfit,
      ['demo-user-001/tryon/tryon-demo.png'],
      harness.saveLook,
      'Look casual',
    ),
    { accepted: true },
  );
  assert.deepEqual(harness.saveLook.received[0], {
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID],
    imagePaths: ['demo-user-001/tryon/tryon-demo.png'],
    suggestedName: 'Look casual',
  });
});

test('hand-off errors are domain errors and never silent', async () => {
  const harness = createIsolatedOutfitsHarness();
  const outfit = await harness.outfits.getOutfit(DEMO_OUTFIT_ID);

  await assert.rejects(
    () => saveOutfitAsLook(outfit, [], harness.saveLook),
    (error) => error instanceof DomainError && error.code === 'INVALID_INPUT',
  );
  await assert.rejects(
    () =>
      requestTryonForOutfit(
        {
          ...outfit,
          garmentIds: [],
        },
        harness.tryon,
      ),
    (error) => error instanceof DomainError && error.code === 'INVALID_INPUT',
  );

  const failingTryon = {
    requestTryon: async () => ({
      ok: false,
      error: { code: 'QUOTA_EXCEEDED', message: 'Sin créditos.', retryable: false },
    }),
  };
  await assert.rejects(
    () => requestTryonForOutfit(outfit, failingTryon),
    (error) => error instanceof DomainError && error.code === 'QUOTA_EXCEEDED',
  );

  const failingSave = {
    saveLook: async () => ({
      ok: false,
      error: { code: 'UNAVAILABLE', message: 'Lookbook caído.', retryable: true },
    }),
  };
  await assert.rejects(
    () => saveOutfitAsLook(outfit, ['demo-user-001/x.png'], failingSave),
    (error) => error instanceof DomainError && error.code === 'UNAVAILABLE',
  );
});

test('local doubles reject foreign users and invalid payloads', async () => {
  const foreignProfile = createFakeProfile(
    { userId: 'other-user-002', styleTags: [], city: null },
    'demo-user-001',
  );
  const profile = await foreignProfile.getProfile();
  assert.equal(profile.ok, false);
  assert.equal(profile.error.code, 'FORBIDDEN');

  const garments = createFakeGarments();
  const missing = await garments.getGarment('missing');
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'NOT_FOUND');

  const harness = createIsolatedOutfitsHarness();
  const invalid = await harness.tryon.requestTryon({ garmentIds: [] });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'INVALID_INPUT');

  const invalidLook = await harness.saveLook.saveLook({
    garmentIds: [DEMO_TOP_ID],
    imagePaths: [],
  });
  assert.equal(invalidLook.ok, false);
  assert.equal(invalidLook.error.code, 'INVALID_INPUT');
});

test('the isolated harness honours empty and error scenarios', async () => {
  const empty = createIsolatedOutfitsHarness({ scenario: 'empty' });
  assert.deepEqual(
    await suggestForProfile(empty.outfits, empty.profile, 'Casual'),
    [],
  );
  await assert.rejects(() => empty.outfits.getOutfit(DEMO_OUTFIT_ID), /No se ha encontrado/);

  const failing = createIsolatedOutfitsHarness({ scenario: 'error' });
  await assert.rejects(
    () => suggestForProfile(failing.outfits, failing.profile, 'Casual'),
    (error) => error instanceof DomainError && error.code === 'KIT_ERROR',
  );
});

test('C never imports another domain in the isolated kit', async () => {
  const { readFileSync } = await import('node:fs');
  const { readdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const roots = ['src/contracts/outfits', 'src/contracts/weather', 'src/features/outfits', 'src/lib/weather'];
  const forbidden = [
    "contracts/account",
    "contracts/wardrobe",
    "contracts/tryon",
    "contracts/lookbook",
    "features/account",
    "features/wardrobe",
    "features/tryon",
  ];
  const files = [];
  for (const root of roots) {
    for (const name of readdirSync(root)) {
      if (name.endsWith('.ts') || name.endsWith('.tsx')) files.push(join(root, name));
    }
  }
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const foreign of forbidden) {
      assert.ok(
        !source.includes(foreign),
        file + ' must not import ' + foreign,
      );
    }
  }
});
