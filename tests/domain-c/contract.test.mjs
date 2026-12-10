import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../../contracts/manifest.json' with { type: 'json' };
import {
  CONTRACT_VERSION,
  DomainError,
  parseMarkOutfitWornRequest,
  parseOutfitDraft,
  parseOutfitRef,
  parseProfileForOutfits,
  parseReplaceGarmentRequest,
  parseSaveLookRequest,
  parseTryonRequest,
  parseWearEvent,
  toFailure,
} from '../../src/contracts/outfits/index.ts';
import {
  consumePublicOutfits,
  publishOutfitsPort,
} from '../../src/contracts/outfits/ports.ts';
import {
  isCold,
  isRainy,
  parseCity,
  parseCityQuery,
  parseWeather,
} from '../../src/contracts/weather/index.ts';
import {
  fixtureCities,
  fixtureOutfits,
  fixtureWearEvents,
} from '../../src/features/outfits/fixtures.ts';

test('the kit follows the published 1.1 manifest for block C', () => {
  assert.equal(manifest.version, '1.1');
  assert.equal(CONTRACT_VERSION, 'v1.1');
  assert.deepEqual(manifest.ownership.C, [
    'outfits',
    'outfit_items',
    'wear_events',
    'wear_event_items',
  ]);
  assert.deepEqual(manifest.assetBuckets.C, []);
  assert.deepEqual(manifest.operations.C, [
    'searchCities',
    'getWeather',
    'suggestOutfits',
    'getOutfit',
    'saveOutfit',
    'replaceGarment',
    'listOutfitsByGarment',
    'markOutfitWorn',
  ]);
  assert.equal(manifest.routes.outfitDetail, '/outfits/[id]');
  assert.equal(manifest.routeIds.outfitDetail, 'outfitId');
  assert.equal(manifest.fixtures.user, 'demo-user-001');
  assert.equal(manifest.fixtures.outfit, 'demo-outfit-001');
  assert.deepEqual(manifest.wearEvent.required, [
    'id',
    'userId',
    'outfitId',
    'garmentIds',
    'occurredAt',
    'idempotencyKey',
  ]);
  assert.equal(manifest.wearEvent.immutable, true);
  assert.deepEqual(manifest.wearEvent.uniqueKey, ['userId', 'idempotencyKey']);
});

test('canonical fixtures parse against the published OutfitRef and WearEvent', () => {
  for (const outfit of fixtureOutfits) {
    const parsed = parseOutfitRef(outfit, 'demo-user-001');
    assert.deepEqual(parsed, outfit);
    assert.deepEqual(Object.keys(parsed).sort(), [
      'explanation',
      'garmentIds',
      'id',
      'occasion',
      'userId',
      'wornCount',
    ]);
  }
  for (const event of fixtureWearEvents) {
    const parsed = parseWearEvent(event, 'demo-user-001');
    assert.deepEqual(parsed, {
      ...event,
      occurredAt: new Date(event.occurredAt).toISOString(),
    });
    assert.deepEqual(Object.keys(parsed).sort(), [
      'garmentIds',
      'id',
      'idempotencyKey',
      'occurredAt',
      'outfitId',
      'userId',
    ]);
  }

  const canonical = fixtureOutfits[0];
  assert.equal(canonical.id, 'demo-outfit-001');
  assert.deepEqual(canonical.garmentIds, [
    'demo-garment-top-001',
    'demo-garment-bottom-001',
  ]);
  const worn = fixtureWearEvents.filter((event) => event.outfitId === canonical.id);
  assert.equal(canonical.wornCount, worn.length);
});

test('outfit parsing is strict and never trusts a client userId', () => {
  const draft = parseOutfitDraft({
    garmentIds: ['demo-garment-top-001', 'demo-garment-bottom-001'],
    occasion: 'Casual',
  });
  assert.deepEqual(draft, {
    garmentIds: ['demo-garment-top-001', 'demo-garment-bottom-001'],
    occasion: 'Casual',
  });

  assert.throws(
    () =>
      parseOutfitDraft({
        garmentIds: ['demo-garment-top-001'],
        occasion: 'Casual',
        userId: 'other-user-002',
      }),
    (error) => error instanceof DomainError && error.code === 'INVALID_INPUT',
  );
  assert.throws(() => parseOutfitDraft({ garmentIds: [], occasion: 'Casual' }));
  assert.throws(() =>
    parseOutfitDraft({
      garmentIds: ['demo-garment-top-001', 'demo-garment-top-001'],
      occasion: 'Casual',
    }),
  );
  assert.throws(() => parseOutfitRef(fixtureOutfits[0], 'other-user-002'));
});

test('replace, wear and hand-off requests keep the agreed v1.1 shape', () => {
  assert.deepEqual(
    parseReplaceGarmentRequest({
      outfitId: 'demo-outfit-001',
      fromGarmentId: 'demo-garment-top-001',
      toGarmentId: 'demo-garment-top-002',
    }),
    {
      outfitId: 'demo-outfit-001',
      fromGarmentId: 'demo-garment-top-001',
      toGarmentId: 'demo-garment-top-002',
    },
  );
  assert.throws(() =>
    parseReplaceGarmentRequest({
      outfitId: 'demo-outfit-001',
      fromGarmentId: 'demo-garment-top-001',
      toGarmentId: 'demo-garment-top-001',
    }),
  );

  assert.deepEqual(
    parseMarkOutfitWornRequest({
      outfitId: 'demo-outfit-001',
      idempotencyKey: 'demo-wear-key-1',
    }),
    { outfitId: 'demo-outfit-001', idempotencyKey: 'demo-wear-key-1' },
  );
  assert.throws(() => parseMarkOutfitWornRequest({ outfitId: 'demo-outfit-001' }));

  assert.deepEqual(
    parseTryonRequest({ outfitId: 'demo-outfit-001', garmentIds: ['demo-garment-top-001'] }),
    { outfitId: 'demo-outfit-001', garmentIds: ['demo-garment-top-001'] },
  );
  assert.deepEqual(
    parseSaveLookRequest({
      outfitId: 'demo-outfit-001',
      garmentIds: ['demo-garment-top-001'],
      imagePaths: ['demo-user-001/tryon/tryon-demo.png'],
      suggestedName: 'Look de oficina',
    }),
    {
      outfitId: 'demo-outfit-001',
      garmentIds: ['demo-garment-top-001'],
      imagePaths: ['demo-user-001/tryon/tryon-demo.png'],
      suggestedName: 'Look de oficina',
    },
  );
  const profile = parseProfileForOutfits(
    { userId: 'demo-user-001', styleTags: ['casual'], city: fixtureCities[0] },
    'demo-user-001',
  );
  assert.equal(profile.city?.name, 'Barcelona');
});

test('weather validation refuses stale, foreign or impossible data', () => {
  assert.equal(parseCityQuery('  bar '), 'bar');
  assert.throws(() => parseCityQuery('b'));

  const barcelona = parseCity(fixtureCities[0]);
  assert.equal(barcelona.countryCode, 'ES');
  assert.throws(() => parseCity({ ...fixtureCities[0], latitude: 200 }));
  assert.throws(() => parseCity({ ...fixtureCities[0], name: '' }));

  const weather = parseWeather(
    {
      city: barcelona,
      observedAt: '2026-12-10T12:00:00Z',
      temperatureC: 11,
      precipitationMm: 4.2,
      weatherCode: 61,
    },
    barcelona,
  );
  assert.equal(weather.weatherCode, '61');
  assert.equal(isCold(weather), true);
  assert.equal(isRainy(weather), true);
  assert.throws(() => parseWeather({ ...weather, city: fixtureCities[2] }, barcelona));
  assert.throws(() => parseWeather({ ...weather, temperatureC: 120 }));
  assert.throws(() => parseWeather({ ...weather, observedAt: 'ayer' }));
});

test('the public boundary maps exceptions to Result and back', async () => {
  const port = publishOutfitsPort({
    suggestOutfits: async () => [],
    getOutfit: async () => {
      throw new DomainError('NOT_FOUND', 'No existe.', false);
    },
    saveOutfit: async (draft) => ({ ...fixtureOutfits[0], ...draft, id: 'new-outfit' }),
    replaceGarment: async () => fixtureOutfits[0],
    listOutfitsByGarment: async () => [],
    markOutfitWorn: async () => ({
      outfit: fixtureOutfits[0],
      event: fixtureWearEvents[0],
      replayed: false,
    }),
  });

  const found = await port.getOutfit('missing');
  assert.equal(found.ok, false);
  assert.equal(found.error.code, 'NOT_FOUND');
  assert.deepEqual(toFailure(new Error('boom')).code, 'UNEXPECTED');

  const internal = consumePublicOutfits(port);
  await assert.rejects(() => internal.getOutfit('missing'), /No existe/);
  assert.deepEqual(await internal.suggestOutfits({ occasion: 'Casual' }), []);
});
