import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import manifest from '../../contracts/manifest.json' with { type: 'json' };
import { DomainError, parseGarment, parseGarmentTags } from '../../src/contracts/wardrobe/index.ts';
import { consumePublicWardrobe, publishWardrobePort } from '../../src/contracts/wardrobe/ports.ts';
import { createSupabaseWardrobe } from '../../src/features/wardrobe/api.ts';
import { GARMENT_SEEDS, garmentFixtures } from '../../src/features/wardrobe/fixturesData.ts';
import {
  createFixtureWardrobe,
  emptyFixtureWardrobe,
  failingFixtureWardrobe,
  loadingFixtureWardrobe,
} from '../../src/features/wardrobe/kit.ts';

const user = 'demo-user-001';
const visibleFixtures = garmentFixtures.filter((g) => g.status === 'ready' && !g.archived);

test('the kit follows the published 1.1 contract and shared ids', () => {
  assert.equal(manifest.version, '1.1');
  assert.ok(manifest.ownership.B.includes('garments'));
  assert.deepEqual(manifest.assetBuckets.B, ['garment-images']);
  assert.equal(manifest.routes.garmentDetail, '/garments/[id]');
  assert.equal(manifest.routeIds.garmentDetail, 'garmentId');
  assert.equal(manifest.wearEvent.immutable, true);

  const ids = garmentFixtures.map((garment) => garment.id);
  assert.ok(ids.includes('demo-garment-top-001'));
  assert.ok(ids.includes('demo-garment-bottom-001'));
  for (const garment of garmentFixtures) {
    const parsed = parseGarment(garment, 'demo-user-001');
    assert.equal(parsed.userId, 'demo-user-001');
    assert.equal(parsed.asset?.bucket, 'garment-images');
    assert.ok(parsed.asset?.path.startsWith('demo-user-001/'));
  }
});

test('the demo closet ships 25 stable fixtures with their own images', () => {
  assert.equal(garmentFixtures.length, 25);
  assert.equal(new Set(garmentFixtures.map((garment) => garment.id)).size, 25);
  const visible = garmentFixtures.filter(
    (garment) => garment.status === 'ready' && !garment.archived,
  );
  assert.equal(visible.length, 24);
  for (const seed of GARMENT_SEEDS) {
    assert.doesNotThrow(() =>
      readFileSync(new URL('../../assets/wardrobe/' + seed.file + '.png', import.meta.url)),
    );
  }
});

test('success scenario supports the full wardrobe lifecycle without network', async () => {
  const wardrobe = createFixtureWardrobe();
  const listed = await wardrobe.listGarments();
  assert.equal(listed.length, visibleFixtures.length);

  const pending = await wardrobe.createGarment({
    id: 'kit-garment-1',
    userId: user,
    asset: { bucket: 'garment-images', path: user + '/kit-garment-1.jpg' },
    category: 'top',
    status: 'pending',
  });
  assert.equal(pending.status, 'pending');
  assert.equal((await wardrobe.getGarment('kit-garment-1')).status, 'pending');

  const tagged = await wardrobe.tagGarment('kit-garment-1');
  assert.deepEqual(parseGarmentTags(tagged), tagged);

  const saved = await wardrobe.updateGarmentTags({
    id: 'kit-garment-1',
    userId: user,
    tags: tagged,
  });
  assert.equal(saved.status, 'ready');
  const renamed = await wardrobe.updateGarment({
    id: 'kit-garment-1',
    userId: user,
    name: 'Prenda kit',
  });
  assert.equal(renamed.name, 'Prenda kit');

  const archived = await wardrobe.archiveGarment('kit-garment-1');
  assert.equal(archived.archived, true);
  assert.equal(
    (await wardrobe.listGarments()).some((g) => g.id === 'kit-garment-1'),
    false,
  );

  await wardrobe.deleteGarment('kit-garment-1');
  await assert.rejects(
    () => wardrobe.getGarment('kit-garment-1'),
    (error) => {
      assert.equal(error.code, 'NOT_FOUND');
      return true;
    },
  );
});

test('empty and error scenarios are explicit and have no side effects', async () => {
  assert.deepEqual(await emptyFixtureWardrobe().listGarments(), []);

  const failing = failingFixtureWardrobe();
  await assert.rejects(
    () => failing.listGarments(),
    (error) => {
      assert.equal(error.code, 'KIT_ERROR');
      assert.equal(error.retryable, true);
      return true;
    },
  );
  await assert.rejects(() => failing.getGarment('demo-garment-top-001'), /fallar/);
});

test('loading scenario stays pending until the delayed response resolves', async () => {
  const wardrobe = loadingFixtureWardrobe(20);
  let settled = false;
  const promise = wardrobe.listGarments().then((result) => {
    settled = true;
    return result;
  });
  await Promise.resolve();
  assert.equal(settled, false);
  const result = await promise;
  assert.ok(result.length > 0);
});

test('the usage fixture proves history is not inherited by a replacement piece', async () => {
  const wardrobe = createFixtureWardrobe();
  const historical = await wardrobe.getGarmentUsage('demo-garment-top-001');
  assert.equal(historical.wornCount, 5);
  assert.equal(historical.outfits.length, 1);
  assert.deepEqual(historical.outfits[0].garmentIds, [
    'demo-garment-top-002',
    'demo-garment-bottom-001',
  ]);

  const replacement = await wardrobe.getGarmentUsage('demo-garment-top-002');
  assert.equal(replacement.wornCount, 0);
  assert.deepEqual(await wardrobe.listOutfitsByGarment('demo-garment-top-002'), []);
});

test('producer and consumer ports interoperate through the Result envelope', async () => {
  const internal = createFixtureWardrobe();
  const publicPort = publishWardrobePort(internal);
  const listed = await publicPort.listGarments({ category: 'top' });
  assert.equal(listed.ok, true);
  if (listed.ok) assert.ok(listed.data.every((g) => g.category === 'top'));

  const consumer = consumePublicWardrobe(publicPort);
  assert.equal((await consumer.getGarment('demo-garment-top-001')).id, 'demo-garment-top-001');

  const failingPublic = publishWardrobePort(failingFixtureWardrobe());
  const failure = await failingPublic.listGarments();
  assert.equal(failure.ok, false);
  if (!failure.ok) {
    assert.equal(failure.error.code, 'KIT_ERROR');
    assert.equal(failure.error.retryable, true);
  }
  await assert.rejects(() => consumePublicWardrobe(failingPublic).listGarments(), DomainError);
});

test('a screen can swap the fixture mock for the real adapter without changing code', async () => {
  const consume = async (port) => {
    const tops = await port.listGarments({ category: 'top' });
    const usage = await port.getGarmentUsage(tops[0].id);
    return { tops: tops.length, wornCount: usage.wornCount, outfits: usage.outfits.length };
  };

  const mock = await consume(createFixtureWardrobe());
  assert.deepEqual(mock, { tops: 5, wornCount: 5, outfits: 1 });

  const real = createSupabaseWardrobe({
    url: 'https://project.supabase.co',
    publishableKey: 'public',
    session: { userId: user, accessToken: 'token' },
    fetcher: async (url) => {
      if (url.includes('/rest/v1/garments?')) {
        return new Response(
          JSON.stringify([
            {
              id: 'g-top',
              user_id: user,
              name: 'Camiseta',
              image_path: user + '/tee.png',
              category: 'top',
              colors: ['blanco'],
              seasons: ['verano'],
              style_tags: ['casual'],
              tryonable: true,
              status: 'ready',
              archived: false,
              created_at: '2026-12-09T12:00:00Z',
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('/rest/v1/wear_event_items')) {
        return new Response(
          JSON.stringify([
            {
              event_id: 'e1',
              wear_events: {
                id: 'e1',
                outfit_id: 'o1',
                occurred_at: '2026-12-01T09:00:00Z',
                user_id: user,
              },
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('/rest/v1/outfits')) {
        return new Response(JSON.stringify([{ id: 'o1', user_id: user, garment_ids: ['g-top'] }]), {
          status: 200,
        });
      }
      throw new Error('unexpected ' + url);
    },
  });
  const swapped = await consume(real);
  assert.deepEqual(swapped, { tops: 1, wornCount: 1, outfits: 1 });
});
