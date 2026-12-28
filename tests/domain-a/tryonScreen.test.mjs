/** US-12 (#23, #20): screen helpers, live lookups and the SaveLookRequest handed to D. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import { createSupabaseLookups } from '../../src/features/tryon/lookups.ts';
import { parseSaveLook } from '../../src/contracts/lookbook/index.ts';
import { createFakeLookSaver } from '../../src/features/tryon/doubles.ts';
import { saveLookParams, saveLookRoute } from '../../src/features/tryon/saveLook.ts';
import { categoryLabel, garmentLabel, hotspotFor } from '../../src/features/tryon/tryonPills.ts';
import { mergeTryons } from '../../src/features/tryon/useTryonSession.ts';

const user = 'user-1';
const ready = (garmentId, id = 't-' + garmentId) => ({
  id,
  userId: user,
  garmentId,
  status: 'ready',
  imagePath: user + '/' + id + '.png',
});

test('Guardar sends only copied images, the latest per garment, as tryon-images assets', () => {
  const params = saveLookParams(
    [
      { ...ready('top', 't-old'), status: 'rejected', imagePath: undefined },
      ready('top', 't-new'),
      ready('jeans'),
      {
        id: 't-coat',
        userId: user,
        garmentId: 'coat',
        status: 'ready',
        previewUrl: 'https://cdn/r.png',
      },
      { id: 't-dress', userId: user, garmentId: 'dress', status: 'processing' },
    ],
    'outfit-1',
  );
  assert.deepEqual(params, {
    garmentIds: ['top', 'jeans'],
    imagePaths: [user + '/t-new.png', user + '/t-jeans.png'],
    outfitId: 'outfit-1',
    suggestedName: 'Mi prueba virtual',
    assets: [
      { bucket: 'tryon-images', path: user + '/t-new.png' },
      { bucket: 'tryon-images', path: user + '/t-jeans.png' },
    ],
  });
  const route = saveLookRoute([ready('top')], 'outfit-1');
  assert.equal(route.pathname, '/lookbook/save');
  assert.deepEqual(JSON.parse(route.params.request).garmentIds, ['top']);
  assert.equal(
    saveLookRoute([{ ...ready('top'), imagePath: undefined, previewUrl: 'https://x' }]),
    undefined,
  );
  assert.equal(saveLookParams([]), undefined);
});

test('#20 isolated receiver: D accepts the route payload and keeps the images in tryon-images', async () => {
  const route = saveLookRoute([ready('top'), ready('jeans')], 'outfit-1');
  const request = JSON.parse(route.params.request);

  // What D's SaveLookSheet does with ?request=: adds the name and an idempotency key.
  const look = parseSaveLook(
    { ...request, name: request.suggestedName, idempotencyKey: 'save-1' },
    user,
  );
  assert.equal(look.name, 'Mi prueba virtual');
  assert.equal(look.outfitId, 'outfit-1');
  assert.deepEqual(look.garmentIds, ['top', 'jeans']);
  assert.deepEqual(
    look.assets.map((a) => a.bucket),
    ['tryon-images', 'tryon-images'],
  );

  // Another account cannot save our images.
  assert.throws(
    () => parseSaveLook({ ...request, name: 'x', idempotencyKey: 'save-2' }, 'user-2'),
    { code: 'FORBIDDEN_ASSET' },
  );

  const saver = createFakeLookSaver();
  assert.equal((await saver.openSaveLook(request)).ok, true);
  assert.deepEqual(saver.received[0].imagePaths, [user + '/t-top.png', user + '/t-jeans.png']);
});

test('labels and approximate hotspots per category', () => {
  assert.equal(garmentLabel({ name: '  Cárdigan  ', category: 'top' }), 'Cárdigan');
  assert.equal(garmentLabel({ category: 'bottom' }), 'Parte de abajo');
  assert.equal(categoryLabel('unknown'), 'Prenda');
  assert.ok(hotspotFor('top').top < hotspotFor('bottom').top, 'tops above trousers');
  assert.deepEqual(hotspotFor('scarf'), { top: 45, left: 50 });
});

test('mergeTryons replaces by id and appends retries', () => {
  const first = { id: 'a', userId: user, garmentId: 'g', status: 'pending' };
  const done = { ...first, status: 'ready', imagePath: user + '/a.png' };
  const retry = { id: 'b', userId: user, garmentId: 'g', status: 'pending' };
  assert.deepEqual(mergeTryons([first], [done]), [done]);
  assert.deepEqual(
    mergeTryons([done], [retry]).map((t) => t.id),
    ['a', 'b'],
  );
});

const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const lookups = (fetcher) =>
  createSupabaseLookups({
    url: 'https://p.supabase.co',
    publishableKey: 'pk',
    fetcher,
    session: async () => ({ userId: user, email: 'a@b.c', accessToken: 'jwt', isDemo: false }),
  });

test('live lookups read the own outfit and garments in outfit order', async () => {
  const calls = [];
  const port = lookups(async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization });
    if (String(url).includes('/rest/v1/outfits')) {
      return json([
        {
          id: 'o-1',
          user_id: user,
          outfit_items: [{ garment_id: 'g-2' }, { garment_id: 'g-1' }, { garment_id: 'gone' }],
        },
      ]);
    }
    return json([
      {
        id: 'g-1',
        user_id: user,
        name: 'Blusa',
        image_path: user + '/1.jpg',
        category: 'top',
        tryonable: true,
        status: 'ready',
        archived: false,
      },
      {
        id: 'g-2',
        user_id: user,
        name: null,
        image_path: user + '/2.jpg',
        category: 'shoes',
        tryonable: false,
        status: 'ready',
        archived: false,
      },
    ]);
  });
  const { outfit, garments } = await port.loadOutfit('o-1');
  assert.deepEqual(outfit.garmentIds, ['g-2', 'g-1', 'gone']);
  assert.deepEqual(
    garments.map((g) => [g.id, g.name, g.category]),
    [
      ['g-2', undefined, 'shoes'],
      ['g-1', 'Blusa', 'top'],
    ],
  );
  assert.match(
    calls[0].url,
    /outfits\?select=id,user_id,outfit_items\(garment_id\)&id=eq\.o-1&user_id=eq\.user-1/,
  );
  assert.match(calls[1].url, /garments\?select=.*&user_id=eq\.user-1&id=in\.\(g-2,g-1,gone\)/);
  assert.ok(
    calls.every((call) => call.auth === 'Bearer jwt'),
    'user token, never service role',
  );

  const missing = lookups(async () => json([]));
  await assert.rejects(() => missing.loadOutfit('o-x'), { code: 'NOT_FOUND' });
});

test('signed URLs only for the user own A/B images', async () => {
  const port = lookups(async () => json({ signedURL: '/object/sign/tryon-images/x?token=t' }));
  assert.equal(
    await port.signedUrl({ bucket: 'tryon-images', path: user + '/x.png' }),
    'https://p.supabase.co/storage/v1/object/sign/tryon-images/x?token=t',
  );
  await assert.rejects(() => port.signedUrl({ bucket: 'tryon-images', path: 'other/x.png' }), {
    code: 'FORBIDDEN_ASSET',
  });
  await assert.rejects(() => port.signedUrl({ bucket: 'look-images', path: user + '/x.png' }), {
    code: 'FORBIDDEN_ASSET',
  });
});

test('#24 demo: the blouse is rejected once, «Reintentar» then gives a ready try-on', async () => {
  const { createMockTryon } = await import('../../src/features/tryon/mock.ts');
  const { createFakeGarments, createFakeOutfits } =
    await import('../../src/features/tryon/doubles.ts');
  const { completeProfile } = await import('../../src/features/account/fixtures.ts');
  const { DEMO_OUTFIT_ID, DEMO_REJECTED_ID, fixtureGarments } =
    await import('../../src/features/tryon/fixtures.ts');
  const { buildPills } = await import('../../src/features/tryon/tryonPills.ts');
  const port = createMockTryon({
    profile: async () => completeProfile,
    garments: createFakeGarments(),
    outfits: createFakeOutfits(),
    rejectOnceGarmentIds: [DEMO_REJECTED_ID],
    pollsToFinish: 1,
  });
  const blouse = fixtureGarments.filter((g) => g.id === DEMO_REJECTED_ID);
  const request = { outfitId: DEMO_OUTFIT_ID, garmentIds: [DEMO_REJECTED_ID] };

  const [first] = await port.createTryon(request);
  const rejected = await port.getTryon(first.id);
  let [pill] = buildPills(blouse, [rejected], completeProfile.userId);
  assert.deepEqual([pill.state, pill.canRetry], ['rejected', true]);
  assert.match(pill.message, /No hemos podido probar esta prenda/);

  const [second] = await port.createTryon(request);
  const ready = await port.getTryon(second.id);
  [pill] = buildPills(blouse, [rejected, ready], completeProfile.userId);
  assert.equal(pill.state, 'ready');
  assert.notEqual(second.id, first.id, 'a retry is a new try-on');
});

test('every literal accessible label on the try-on screen is unique', () => {
  // Two controls with the same accessible name (the floating save over the result
  // carousel and the full-width save below it) broke Playwright strict mode in
  // tests/domain-d/e2e/domain.spec.mjs and read as duplicates for screen readers.
  const screen = plainSource(readFileSync(new URL('../../src/features/tryon/TryonScreen.tsx', import.meta.url), 'utf8'));
  const labels = [...screen.matchAll(/\b(?:label|accessibilityLabel)="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(labels.length >= 10, 'expected literal labels, found ' + labels.length);
  const seen = new Set();
  for (const label of labels) {
    assert.ok(!seen.has(label), 'duplicate accessible label: "' + label + '"');
    seen.add(label);
  }
});
