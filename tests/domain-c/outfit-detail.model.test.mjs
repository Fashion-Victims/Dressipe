import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../src/contracts/outfits/index.ts';
import {
  DEMO_BOTTOM_ID,
  DEMO_OUTFIT_ID,
  DEMO_TOP_ID,
  DEMO_USER,
  fixtureGarments,
  fixtureOutfits,
} from '../../src/features/outfits/fixtures.ts';
import {
  buildOutfitDetailView,
  capitalize,
  colorsLabel,
  isDisplayableImagePath,
  ownGarments,
  replacementOptions,
  validateReplacement,
  wornCountLabel,
} from '../../src/features/outfits/outfitDetailModel.ts';

const demoOutfit = fixtureOutfits.find((outfit) => outfit.id === DEMO_OUTFIT_ID);

test('detail view lists pieces, explanation and worn count of the outfit', () => {
  const view = buildOutfitDetailView(demoOutfit, fixtureGarments);
  assert.equal(view.id, DEMO_OUTFIT_ID);
  assert.equal(view.title, 'Blanco & Azul');
  assert.equal(view.occasion, 'Casual');
  assert.equal(view.wornCount, 5);
  assert.equal(view.explanation, demoOutfit.explanation);
  assert.equal(view.hasArchived, false);
  assert.deepEqual(view.missingIds, []);
  assert.deepEqual(
    view.garments.map((piece) => piece.id),
    [DEMO_TOP_ID, DEMO_BOTTOM_ID],
  );
  assert.deepEqual(
    view.garments.map((piece) => piece.label),
    ['parte de arriba', 'parte de abajo'],
  );
  assert.deepEqual(
    view.garments.map((piece) => piece.name),
    ['Camiseta blanca', 'Vaquero recto'],
  );
  assert.deepEqual(
    view.garments.map((piece) => piece.wornCount),
    [5, 5],
  );
  assert.deepEqual(view.garments[0].colors, ['blanco']);
  assert.equal(view.garments[0].present, true);
  assert.equal(view.garments[0].available, true);
  assert.equal(view.garments[0].archived, false);
});

test('look title falls back to the occasion when the pieces have no colors', () => {
  const noColor = { ...fixtureGarments[0], colors: [] };
  const outfit = {
    id: 'outfit-sin-color',
    userId: DEMO_USER,
    garmentIds: [noColor.id],
    occasion: 'Trabajo',
    explanation: '',
    wornCount: 0,
  };
  const view = buildOutfitDetailView(outfit, [noColor]);
  assert.equal(view.title, 'Look · Trabajo');
});

test('archived and missing pieces stay visible in the detail but are marked', () => {
  const outfit = {
    id: 'outfit-archivado',
    userId: DEMO_USER,
    garmentIds: ['demo-garment-top-003', 'demo-garment-top-004', 'no-existe', 'other-user-garment-001'],
    occasion: '',
    explanation: '',
    wornCount: 0,
  };
  const view = buildOutfitDetailView(outfit, fixtureGarments);
  assert.equal(view.title, 'Gris & Verde');
  assert.match(view.explanation, /4 prendas de tu armario/);
  assert.equal(view.archivedCount, 1);
  assert.equal(view.hasArchived, true);
  assert.deepEqual(view.missingIds, ['no-existe', 'other-user-garment-001']);
  assert.equal(view.garments[0].archived, true);
  assert.equal(view.garments[0].available, false);
  assert.equal(view.garments[1].archived, false);
  assert.equal(view.garments[1].available, false);
  assert.equal(view.garments[1].present, true);
  assert.equal(view.garments[2].present, false);
  assert.equal(view.garments[2].category, null);
  assert.equal(view.garments[3].present, false);
  assert.equal(view.garments[3].label, 'Prenda no disponible');
});

test('replacement options are own, available, same category and not already in the outfit', () => {
  const options = replacementOptions(demoOutfit, fixtureGarments, DEMO_TOP_ID);
  assert.deepEqual(
    options.map((option) => option.id),
    ['demo-garment-top-002'],
  );
  assert.equal(options[0].label, 'parte de arriba');
  assert.deepEqual(options[0].colors, ['azul']);

  const bottomOptions = replacementOptions(demoOutfit, fixtureGarments, DEMO_BOTTOM_ID);
  assert.deepEqual(
    bottomOptions.map((option) => option.id),
    ['demo-garment-bottom-002'],
  );

  const none = replacementOptions(
    { ...demoOutfit, garmentIds: [DEMO_TOP_ID, 'demo-garment-top-002', DEMO_BOTTOM_ID] },
    fixtureGarments,
    DEMO_TOP_ID,
  );
  assert.deepEqual(none, []);
  assert.deepEqual(replacementOptions(demoOutfit, fixtureGarments, 'no-esta-en-outfit'), []);
});

test('replacement options never include archived, pending or foreign garments', () => {
  const outfit = {
    ...demoOutfit,
    garmentIds: [DEMO_TOP_ID, DEMO_BOTTOM_ID, 'demo-garment-top-003'],
  };
  const options = replacementOptions(outfit, fixtureGarments, 'demo-garment-top-003');
  assert.deepEqual(
    options.map((option) => option.id),
    ['demo-garment-top-002'],
  );
  assert.ok(!options.some((option) => option.id === 'demo-garment-top-004'));
  assert.ok(!options.some((option) => option.id === 'other-user-garment-001'));
});

test('replacement options prefer pieces that share style tags', () => {
  const extra = {
    ...fixtureGarments[2],
    id: 'demo-garment-top-099',
    styleTags: ['trabajo', 'formal', 'extra'],
    colors: ['verde'],
  };
  const garments = [...fixtureGarments, extra];
  const options = replacementOptions(demoOutfit, garments, DEMO_TOP_ID);
  assert.deepEqual(
    options.map((option) => option.id),
    ['demo-garment-top-002', 'demo-garment-top-099'],
  );
});

test('validateReplacement accepts a valid swap and rejects unsafe ones before calling the port', () => {
  const valid = validateReplacement(demoOutfit, fixtureGarments, {
    outfitId: demoOutfit.id,
    fromGarmentId: DEMO_TOP_ID,
    toGarmentId: 'demo-garment-top-002',
  });
  assert.deepEqual(valid, {
    outfitId: demoOutfit.id,
    fromGarmentId: DEMO_TOP_ID,
    toGarmentId: 'demo-garment-top-002',
  });

  const cases = [
    [{ fromGarmentId: 'no-esta', toGarmentId: 'demo-garment-top-002' }, 'INVALID_INPUT'],
    [{ fromGarmentId: DEMO_TOP_ID, toGarmentId: DEMO_TOP_ID }, 'INVALID_INPUT'],
    [{ fromGarmentId: DEMO_TOP_ID, toGarmentId: 'no-existe' }, 'NOT_FOUND'],
    [
      { fromGarmentId: DEMO_TOP_ID, toGarmentId: 'other-user-garment-001' },
      'FORBIDDEN',
    ],
    [{ fromGarmentId: DEMO_TOP_ID, toGarmentId: 'demo-garment-top-003' }, 'INVALID_GARMENTS'],
    [{ fromGarmentId: DEMO_TOP_ID, toGarmentId: 'demo-garment-top-004' }, 'INVALID_GARMENTS'],
    [{ fromGarmentId: DEMO_TOP_ID, toGarmentId: DEMO_BOTTOM_ID }, 'INVALID_INPUT'],
    [
      { fromGarmentId: DEMO_BOTTOM_ID, toGarmentId: 'demo-garment-bottom-001' },
      'INVALID_INPUT',
    ],
  ];
  for (const [patch, code] of cases) {
    assert.throws(
      () =>
        validateReplacement(demoOutfit, fixtureGarments, {
          outfitId: demoOutfit.id,
          ...patch,
        }),
      (error) => error instanceof DomainError && error.code === code,
      JSON.stringify(patch) + ' should fail with ' + code,
    );
  }
  assert.deepEqual(ownGarments(fixtureGarments, DEMO_USER).length, 11);
});

test('labels and displayable image paths are deterministic', () => {
  assert.equal(capitalize('casual'), 'Casual');
  assert.equal(capitalize(''), '');
  assert.equal(colorsLabel([]), 'Sin colores');
  assert.equal(colorsLabel(['blanco', 'azul']), 'Blanco, Azul');
  assert.equal(wornCountLabel(0), 'Sin usos todavía');
  assert.equal(wornCountLabel(1), '1 uso');
  assert.equal(wornCountLabel(5), '5 usos');
  assert.equal(isDisplayableImagePath('https://cdn.example.com/a.png'), true);
  assert.equal(isDisplayableImagePath('demo-user-001/demo-garment-top-001.png'), false);
  assert.equal(isDisplayableImagePath(undefined), false);
});
