import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import {
  DEMO_BOTTOM_ID,
  DEMO_OUTFIT_ID,
  DEMO_TOP_ID,
  DEMO_USER,
  fixtureGarments,
} from '../../src/features/outfits/fixtures.ts';
import {
  changeOutfitGarment,
  createFixtureOutfitDetailDeps,
  loadOutfitDetailData,
} from '../../src/features/outfits/useOutfitDetail.ts';

test('fixture detail data loads the outfit with own garments and the existing explanation', async () => {
  const deps = createFixtureOutfitDetailDeps();
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  assert.equal(data.outfit.id, DEMO_OUTFIT_ID);
  assert.equal(data.view.title, 'Look · Casual');
  assert.match(data.view.explanation, /Camiseta blanca/);
  assert.equal(data.view.wornCount, 5);
  assert.equal(data.view.garments.length, 2);
  assert.ok(data.garments.every((garment) => garment.userId === DEMO_USER));
  assert.ok(data.garments.some((garment) => garment.archived === true));
});

test('the loader rejects a missing id before touching the ports', async () => {
  let called = false;
  const deps = createFixtureOutfitDetailDeps({
    async getOutfit() {
      called = true;
      throw new Error('no debería llamarse');
    },
  });
  await assert.rejects(
    () => loadOutfitDetailData(deps, '   '),
    (error) => error instanceof DomainError && error.code === 'INVALID_INPUT',
  );
  assert.equal(called, false);
});

test('the loader propagates not found, foreign outfit and catalog failures', async () => {
  const deps = createFixtureOutfitDetailDeps();
  await assert.rejects(
    () => loadOutfitDetailData(deps, 'no-existe'),
    (error) => error instanceof DomainError && error.code === 'NOT_FOUND',
  );
  const failing = createFixtureOutfitDetailDeps({
    async getOutfit() {
      throw new DomainError('KIT_ERROR', 'El kit está configurado para fallar.', true);
    },
  });
  await assert.rejects(
    () => loadOutfitDetailData(failing, DEMO_OUTFIT_ID),
    (error) => error instanceof DomainError && error.code === 'KIT_ERROR',
  );
  const failingCatalog = createFixtureOutfitDetailDeps({
    async listGarments() {
      throw new Error('armario no disponible');
    },
  });
  await assert.rejects(() => loadOutfitDetailData(failingCatalog, DEMO_OUTFIT_ID), /armario no disponible/);
});

test('changing a garment updates the outfit and the view without touching worn history', async () => {
  const deps = createFixtureOutfitDetailDeps();
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  const result = await changeOutfitGarment(deps, data, DEMO_TOP_ID, 'demo-garment-top-002');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.outfit.garmentIds, ['demo-garment-top-002', DEMO_BOTTOM_ID]);
  assert.equal(result.outfit.explanation, data.outfit.explanation);
  assert.equal(result.outfit.wornCount, data.outfit.wornCount);
  assert.deepEqual(
    result.view.garments.map((piece) => piece.id),
    ['demo-garment-top-002', DEMO_BOTTOM_ID],
  );
  assert.equal(result.view.garments[0].colors[0], 'azul');

  const persisted = await deps.getOutfit(DEMO_OUTFIT_ID);
  assert.deepEqual(persisted.garmentIds, ['demo-garment-top-002', DEMO_BOTTOM_ID]);
  assert.equal(persisted.wornCount, 5);

  const second = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  assert.equal(second.view.garments[0].id, 'demo-garment-top-002');
});

test('invalid swaps are rejected before the replace port is called', async () => {
  const calls = [];
  const deps = createFixtureOutfitDetailDeps({
    async replaceGarment(request) {
      calls.push(request);
      throw new Error('no debería llamarse');
    },
  });
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  const attempts = [
    ['demo-garment-top-003', 'INVALID_INPUT'],
    ['demo-garment-top-004', /ya no está disponible/],
    ['other-user-garment-001', /No se ha encontrado/],
    ['no-existe', /No se ha encontrado/],
    [DEMO_BOTTOM_ID, /ya está en el outfit/],
    ['demo-garment-dress-001', /misma categoría/],
    [DEMO_TOP_ID, /distinta/],
  ];
  for (const [toId, expected] of attempts) {
    const result = await changeOutfitGarment(deps, data, DEMO_TOP_ID, toId);
    assert.equal(result.ok, false, toId + ' should not be accepted');
    if (result.ok) continue;
    if (expected instanceof RegExp) assert.match(result.message, expected);
    else assert.ok(result.message.length > 0);
  }
  assert.deepEqual(calls, []);

  const archivedFrom = await changeOutfitGarment(
    deps,
    data,
    'demo-garment-top-003',
    'demo-garment-top-002',
  );
  assert.equal(archivedFrom.ok, false);
  assert.deepEqual(calls, []);
});

test('a failure from the replace port is returned as a message and leaves the outfit intact', async () => {
  const deps = createFixtureOutfitDetailDeps({
    async replaceGarment() {
      throw new DomainError('UNAVAILABLE', 'No se ha podido guardar el cambio.', true);
    },
  });
  const data = await loadOutfitDetailData(deps, DEMO_OUTFIT_ID);
  const result = await changeOutfitGarment(deps, data, DEMO_TOP_ID, 'demo-garment-top-002');
  assert.deepEqual(result, { ok: false, message: 'No se ha podido guardar el cambio.' });
  assert.deepEqual(data.outfit.garmentIds, [DEMO_TOP_ID, DEMO_BOTTOM_ID]);
  assert.equal(data.view.garments[0].id, DEMO_TOP_ID);
});

test('garments from other users never leak into the detail or the replacement options', async () => {
  const deps = createFixtureOutfitDetailDeps({
    async getOutfit() {
      return {
        id: 'outfit-ajeno',
        userId: 'other-user-002',
        garmentIds: ['other-user-garment-001'],
        occasion: 'Casual',
        explanation: '',
        wornCount: 0,
      };
    },
    async listGarments() {
      return fixtureGarments.map((garment) => ({ ...garment }));
    },
  });
  const data = await loadOutfitDetailData(deps, 'outfit-ajeno');
  assert.deepEqual(
    data.garments.map((garment) => garment.id),
    ['other-user-garment-001'],
  );
  assert.equal(data.view.garments[0].present, true);
});
