import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DomainError,
  MAX_IDEMPOTENCY_KEY,
  parseSaveLookRequest,
  parseTryonRequest,
} from '../../src/contracts/outfits/index.ts';
import { createFakeSaveLookRequests, createFakeTryonRequests } from '../../src/features/outfits/doubles.ts';
import {
  DEMO_OUTFIT_ID,
  DEMO_TOP_ID,
  fixtureGarments,
} from '../../src/features/outfits/fixtures.ts';
import {
  buildMarkWornRequest,
  buildSaveLookRequest,
  buildTryonRequest,
  createWearKey,
  createWearKeyStore,
  describeWear,
  planSaveLook,
  planTryon,
  saveLookHref,
  tryonHref,
} from '../../src/features/outfits/outfitDetailModel.ts';
import {
  createFixtureOutfitDetailDeps,
  loadOutfitDetailData,
  prepareOutfitLook,
  registerOutfitWear,
  requestOutfitTryon,
} from '../../src/features/outfits/useOutfitDetail.ts';

test('wear keys are bounded, safe and reused until the attempt is settled', () => {
  const key = createWearKey(DEMO_OUTFIT_ID, 1_700_000_000_000, 'abc123!!');
  assert.ok(key.length <= MAX_IDEMPOTENCY_KEY);
  assert.match(key, /^wear-demo-outfit-001-/);
  assert.ok(!/[^a-zA-Z0-9-]/.test(key));
  assert.equal(key, createWearKey(DEMO_OUTFIT_ID, 1_700_000_000_000, 'abc123!!'));
  assert.notEqual(key, createWearKey(DEMO_OUTFIT_ID, 1_700_000_000_001, 'abc123!!'));
  assert.ok(createWearKey('x'.repeat(200), 1, 'nonce').length <= MAX_IDEMPOTENCY_KEY);

  let counter = 0;
  const store = createWearKeyStore((outfitId) => outfitId + '-key-' + ++counter);
  const first = store.keyFor(DEMO_OUTFIT_ID);
  assert.equal(first, 'demo-outfit-001-key-1');
  assert.equal(store.keyFor(DEMO_OUTFIT_ID), first, 'retries reuse the pending key');
  assert.equal(store.keyFor('otro-outfit'), 'otro-outfit-key-2');
  store.settle(DEMO_OUTFIT_ID, 'clave-que-no-es');
  assert.equal(store.keyFor(DEMO_OUTFIT_ID), 'demo-outfit-001-key-3');
  store.settle(DEMO_OUTFIT_ID, 'demo-outfit-001-key-3');
  assert.equal(store.keyFor(DEMO_OUTFIT_ID), 'demo-outfit-001-key-4');
});

test('mark-worn requests validate the key before leaving the client', () => {
  const request = buildMarkWornRequest(DEMO_OUTFIT_ID, 'mi-clave');
  assert.deepEqual(request, { outfitId: DEMO_OUTFIT_ID, idempotencyKey: 'mi-clave' });
  assert.throws(
    () => buildMarkWornRequest(DEMO_OUTFIT_ID, ''),
    (error) => error instanceof DomainError && error.code === 'INVALID_DATA',
  );
  assert.throws(
    () => buildMarkWornRequest(DEMO_OUTFIT_ID, 'x'.repeat(MAX_IDEMPOTENCY_KEY + 1)),
    (error) => error instanceof DomainError && error.code === 'INVALID_DATA',
  );
});

test('Probar builds a v1.1 TryonRequest and targets /tryon/[id] with the outfit id', async () => {
  const deps = createFixtureOutfitDetailDeps();
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  const plan = planTryon(data.outfit);
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.href, tryonHref(DEMO_OUTFIT_ID));
  assert.deepEqual(plan.href, { pathname: '/tryon/[id]', params: { id: DEMO_OUTFIT_ID } });
  assert.deepEqual(plan.request, buildTryonRequest(data.outfit));
  assert.deepEqual(parseTryonRequest(plan.request), {
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: [DEMO_TOP_ID, 'demo-garment-bottom-001'],
  });
  assert.equal(planTryon({ ...data.outfit, garmentIds: [] }).ok, false);
});

test('Probar delivers the request to the local A receiver and surfaces receiver errors', async () => {
  const receiver = createFakeTryonRequests();
  const deps = createFixtureOutfitDetailDeps({ tryonPort: receiver });
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  const result = await requestOutfitTryon(deps, data.outfit);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.href.pathname, '/tryon/[id]');
  assert.equal(result.href.params.id, DEMO_OUTFIT_ID);
  assert.equal(receiver.received.length, 1);
  assert.deepEqual(receiver.received[0], {
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: data.outfit.garmentIds,
  });

  const failing = createFixtureOutfitDetailDeps({
    tryonPort: {
      requestTryon: async () => ({
        ok: false,
        error: { code: 'QUOTA_EXCEEDED', message: 'Sin créditos para probar.', retryable: false },
      }),
    },
  });
  const failure = await requestOutfitTryon(failing, data.outfit);
  assert.deepEqual(failure, { ok: false, message: 'Sin créditos para probar.' });
});

test('Guardar builds a v1.1 SaveLookRequest for /lookbook/save and never sends foreign or URI images', async () => {
  const deps = createFixtureOutfitDetailDeps();
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  const request = buildSaveLookRequest(data.outfit, data.garments);
  assert.deepEqual(request, {
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: [DEMO_TOP_ID, 'demo-garment-bottom-001'],
    imagePaths: ['demo-user-001/demo-garment-top-001.png', 'demo-user-001/demo-garment-bottom-001.png'],
    suggestedName: 'Look · Casual',
  });
  assert.deepEqual(parseSaveLookRequest(request), request);

  const href = saveLookHref(request);
  assert.equal(href.pathname, '/lookbook/save');
  const decoded = JSON.parse(href.params.request);
  assert.deepEqual(decoded, request);
  assert.deepEqual(parseSaveLookRequest(decoded), request);

  const withRemote = fixtureGarments.map((garment) =>
    garment.id === DEMO_TOP_ID
      ? { ...garment, imagePath: 'https://cdn.example.com/top.png' }
      : garment.id === 'demo-garment-bottom-001'
        ? { ...garment, imagePath: 'other-user-002/x.png' }
        : garment,
  );
  assert.throws(
    () => buildSaveLookRequest(data.outfit, withRemote),
    (error) => error instanceof DomainError && error.code === 'INVALID_INPUT',
  );
  const noImages = planSaveLook(data.outfit, withRemote);
  assert.equal(noImages.ok, false);
  if (!noImages.ok) assert.match(noImages.message, /no tiene imágenes/);

  const foreignOnly = planSaveLook(data.outfit, fixtureGarments.filter((g) => g.id === 'other-user-garment-001'));
  assert.equal(foreignOnly.ok, false);
});

test('Guardar emits SaveLookRequest to the local D receiver and returns the round-tripped route', async () => {
  const receiver = createFakeSaveLookRequests();
  const deps = createFixtureOutfitDetailDeps({ saveLookPort: receiver });
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  const result = await prepareOutfitLook(deps, data.outfit, data.garments);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(receiver.received.length, 1);
  assert.deepEqual(receiver.received[0], result.request);
  assert.deepEqual(result.request, {
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: [DEMO_TOP_ID, 'demo-garment-bottom-001'],
    imagePaths: ['demo-user-001/demo-garment-top-001.png', 'demo-user-001/demo-garment-bottom-001.png'],
    suggestedName: 'Look · Casual',
  });
  assert.equal(result.href.pathname, '/lookbook/save');
  assert.deepEqual(parseSaveLookRequest(JSON.parse(result.href.params.request)), result.request);

  const failing = createFixtureOutfitDetailDeps({
    saveLookPort: {
      saveLook: async () => ({
        ok: false,
        error: { code: 'UNAVAILABLE', message: 'Lookbook caído.', retryable: true },
      }),
    },
  });
  const failure = await prepareOutfitLook(failing, data.outfit, data.garments);
  assert.deepEqual(failure, { ok: false, message: 'Lookbook caído.' });
});

test('Me lo he puesto sums one use, replays idempotently and keeps the key for retries', async () => {
  const deps = createFixtureOutfitDetailDeps();
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  assert.equal(data.view.wornCount, 5);

  const fixedKeys = createWearKeyStore(() => 'clave-fija');
  const first = await registerOutfitWear(deps, data, fixedKeys);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.replayed, false);
  assert.equal(first.outfit.wornCount, 6);
  assert.equal(first.view.wornCount, 6);
  assert.equal(first.marked.event.garmentIds.length, 2);
  assert.equal(first.message, 'Registrado. Lo has usado 6 veces.');

  const replay = await registerOutfitWear(deps, data, fixedKeys);
  assert.equal(replay.ok, true);
  if (!replay.ok) return;
  assert.equal(replay.replayed, true);
  assert.equal(replay.outfit.wornCount, 6);
  assert.equal(replay.message, 'Este uso ya estaba registrado: no se ha sumado otro.');

  const stored = await deps.getOutfit(DEMO_OUTFIT_ID);
  assert.equal(stored.wornCount, 6);
});

test('a failed wear attempt reuses the same idempotency key on retry and returns the domain message', async () => {
  const keysSeen = [];
  let attempt = 0;
  const base = createFixtureOutfitDetailDeps();
  const deps = createFixtureOutfitDetailDeps({
    async markOutfitWorn(request) {
      attempt += 1;
      keysSeen.push(request.idempotencyKey);
      if (attempt === 1) {
        throw new DomainError('NETWORK', 'La conexión se ha cortado.', true);
      }
      return base.markOutfitWorn(request);
    },
  });
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  let generated = 0;
  const store = createWearKeyStore((outfitId) => outfitId + '-retry-' + ++generated);

  const failed = await registerOutfitWear(deps, data, store);
  assert.deepEqual(failed, { ok: false, message: 'La conexión se ha cortado.' });
  const retried = await registerOutfitWear(deps, data, store);
  assert.equal(retried.ok, true);
  if (!retried.ok) return;
  assert.equal(generated, 1);
  assert.deepEqual(keysSeen, ['demo-outfit-001-retry-1', 'demo-outfit-001-retry-1']);
  assert.equal(retried.outfit.wornCount, 6);
  assert.equal(retried.replayed, false);
});

test('describeWear handles singular, plural and replay copy', () => {
  const base = {
    id: 'e1',
    userId: 'demo-user-001',
    outfitId: DEMO_OUTFIT_ID,
    garmentIds: [DEMO_TOP_ID],
    occurredAt: '2026-12-10T09:00:00.000Z',
    idempotencyKey: 'k1',
  };
  const outfit = {
    id: DEMO_OUTFIT_ID,
    userId: 'demo-user-001',
    garmentIds: [DEMO_TOP_ID],
    occasion: 'Casual',
    explanation: '',
    wornCount: 1,
  };
  assert.equal(describeWear({ outfit, event: base, replayed: false }), 'Registrado. Lo has usado 1 vez.');
  assert.equal(
    describeWear({ outfit: { ...outfit, wornCount: 3 }, event: base, replayed: false }),
    'Registrado. Lo has usado 3 veces.',
  );
  assert.match(describeWear({ outfit, event: base, replayed: true }), /ya estaba registrado/);
});
