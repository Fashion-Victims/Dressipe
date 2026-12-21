import test from 'node:test';
import assert from 'node:assert/strict';
import { completeProfile } from '../../src/features/account/fixtures.ts';
import { createFixtureWardrobe } from '../../src/features/wardrobe/kit.ts';
import { createFixtureOutfits } from '../../src/features/outfits/mock.ts';
import {
  buildSaveLookRequest,
  saveLookHref,
} from '../../src/features/outfits/outfitDetailModel.ts';
import { parseSaveLook } from '../../src/contracts/lookbook/index.ts';
import { fixtureGarments, fixtureOutfits } from '../../src/features/outfits/fixtures.ts';
import { createMockTryon } from '../../src/features/tryon/mock.ts';
import { createFakeGarments, createFakeOutfits } from '../../src/features/tryon/doubles.ts';
import { saveLookRoute } from '../../src/features/tryon/saveLook.ts';
import { matchByAttributes, outfitFromMatch } from '../../src/features/inspiration/matching.ts';
import { demoAssetKey } from '../../src/features/lookbook/demoAssets.ts';
import { createLocalLookRepository } from '../../src/features/lookbook/repository.ts';
import { createLookExportPort } from '../../src/features/lookbook/export.ts';

const user = completeProfile.userId;

test('#83: inspiration → wardrobe → outfit → demo try-on → reopen look → export → wear once', async () => {
  const garments = await createFixtureWardrobe().listGarments();
  const match = matchByAttributes(
    {
      id: 'demo-reference',
      userId: user,
      pieces: [
        { category: 'top', colors: ['blanco'] },
        { category: 'bottom', colors: ['azul'] },
      ],
    },
    garments,
    user,
  );
  const draft = outfitFromMatch(match, garments, user);
  assert.equal(draft.garmentIds.length, 2);
  const outfits = createFixtureOutfits({ garments });
  const outfit = await outfits.saveOutfit({
    occasion: draft.occasion,
    explanation: draft.explanation,
    garmentIds: draft.garmentIds,
  });
  const provider = createMockTryon({
    profile: async () => completeProfile,
    outfits: createFakeOutfits([outfit]),
    garments: createFakeGarments(garments),
  });
  const [job] = await provider.createTryon({
    outfitId: outfit.id,
    garmentIds: [outfit.garmentIds[0]],
  });
  const processing = await provider.getTryon(job.id);
  assert.equal(processing.status, 'processing');
  assert.equal(saveLookRoute([processing], outfit.id), undefined);
  const ready = await provider.getTryon(job.id);
  const route = saveLookRoute([ready], outfit.id);
  assert.equal(route.pathname, '/lookbook/save');
  const request = {
    ...JSON.parse(route.params.request),
    name: 'Domingo',
    idempotencyKey: 'save-only-once',
  };
  const rows = new Map();
  const store = {
    getItem: async (key) => rows.get(key) ?? null,
    setItem: async (key, value) => rows.set(key, value),
  };
  const reopen = () => createLocalLookRepository(store, user, () => 'saved-look');
  const saved = await reopen().saveLook(request);
  assert.deepEqual(await reopen().saveLook(request), saved);
  assert.equal((await reopen().listLooks()).length, 1);
  assert.equal(saved.outfitId, outfit.id);
  assert.deepEqual(saved.assets, [ready.asset]);
  const exported = [];
  const port = createLookExportPort(
    {
      ...reopen(),
      resolveAsset: async (asset) => demoAssetKey(asset, user),
    },
    async (key, intent) => {
      exported.push([key, intent]);
      return 'downloaded';
    },
  );
  assert.deepEqual(await port.downloadLook(saved.id), { ok: true, data: 'downloaded' });
  assert.deepEqual(exported, [['tryon', 'download']]);
  const wear = { outfitId: saved.outfitId, idempotencyKey: 'wear-only-once' };
  await outfits.markOutfitWorn(wear);
  assert.equal((await outfits.markOutfitWorn(wear)).replayed, true);
  assert.equal((await outfits.getOutfit(saved.outfitId)).wornCount, 1);
});

test('outfit and wardrobe fixture paths resolve to the same illustration for each active C garment', async () => {
  const wardrobe = await createFixtureWardrobe().listGarments();
  for (const garment of fixtureGarments.filter(
    (g) => g.userId === user && !g.archived && g.status === 'ready',
  )) {
    const matching = wardrobe.find((item) => item.id === garment.id);
    assert.ok(matching, garment.id);
    const expected = demoAssetKey(matching.asset, user);
    for (const bucket of ['garment-images', 'look-images']) {
      assert.equal(demoAssetKey({ bucket, path: garment.imagePath }, user), expected);
    }
  }
});

test('only recognised demo photos in the correct account and bucket can resolve', () => {
  const photo = { bucket: 'tryon-images', path: user + '/tryon-demo.jpeg' };
  assert.equal(demoAssetKey(photo, user), 'tryon');
  assert.throws(() => demoAssetKey(photo, 'other'), { code: 'FORBIDDEN_ASSET' });
  assert.throws(() => demoAssetKey({ ...photo, bucket: 'body-photos' }, user), {
    code: 'NOT_FOUND',
  });
  for (const file of [
    'unknown.jpeg',
    'someone/tryon-demo.jpeg',
    'tryon-mock-tryon-123.png.bak',
    'top.png',
  ]) {
    assert.throws(() => demoAssetKey({ ...photo, path: user + '/' + file }, user), {
      code: 'NOT_FOUND',
    });
  }
});

test('C save route without explicit buckets resolves both demo garments in outfit order', () => {
  const request = buildSaveLookRequest(fixtureOutfits[0], fixtureGarments);
  const route = saveLookHref(request);
  const parsed = parseSaveLook(
    {
      ...JSON.parse(route.params.request),
      name: 'Sábado',
      idempotencyKey: 'outfit-once',
    },
    user,
  );
  assert.deepEqual(
    parsed.assets.map((asset) => demoAssetKey(asset, user)),
    ['tee', 'jeans'],
  );
});
