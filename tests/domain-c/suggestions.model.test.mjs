import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureGarments } from '../../src/features/outfits/fixtures.ts';
import {
  MAX_PROPOSALS,
  buildSuggestionCards,
  insufficientCopy,
  isDisplayableImagePath,
  lookTitle,
  mergeRegenerated,
  normalizeSuggestions,
  resolveMood,
  resolveOccasion,
  rotateSuggestions,
  sameSuggestionSet,
  suggestionSignature,
} from '../../src/features/outfits/suggestionsModel.ts';

const OWN_READY = fixtureGarments.filter(
  (garment) =>
    garment.userId === 'demo-user-001' && garment.status === 'ready' && garment.archived !== true,
);

function suggestion(garmentIds, explanation = 'Explicación de prueba.') {
  return { occasion: 'Casual', explanation, garmentIds };
}

test('occasion and mood accept chip values, labels and fall back to defaults', () => {
  assert.deepEqual(resolveOccasion('trabajo'), { value: 'trabajo', label: 'Trabajo' });
  assert.deepEqual(resolveOccasion('CASUAL'), { value: 'casual', label: 'Casual' });
  assert.deepEqual(resolveOccasion('Cita'), { value: 'cita', label: 'Cita' });
  assert.deepEqual(resolveOccasion(['fiesta', 'cita']), { value: 'fiesta', label: 'Fiesta' });
  assert.deepEqual(resolveOccasion(undefined), { value: 'casual', label: 'Casual' });
  assert.deepEqual(resolveOccasion('desconocida'), { value: 'casual', label: 'Casual' });
  assert.deepEqual(resolveMood('elegante'), { value: 'elegante', label: 'Elegante' });
  assert.deepEqual(resolveMood('Cómodo'), { value: 'comodo', label: 'Cómodo' });
  assert.deepEqual(resolveMood('raro'), { value: 'comodo', label: 'Cómodo' });
});

test('normalization keeps only proposals made of own ready garments and caps at 3', () => {
  const raw = [
    suggestion(['other-user-garment-001', 'demo-garment-shoes-001']),
    suggestion(['demo-garment-top-003', 'demo-garment-shoes-001']),
    suggestion(['demo-garment-top-004', 'demo-garment-shoes-001']),
    suggestion(['prenda-inexistente']),
    suggestion(['demo-garment-top-001', 'demo-garment-top-001']),
    suggestion(['demo-garment-top-001', 'demo-garment-bottom-001', 'demo-garment-shoes-001']),
    suggestion(['demo-garment-shoes-001', 'demo-garment-bottom-001', 'demo-garment-top-001']),
    suggestion(['demo-garment-top-002', 'demo-garment-bottom-002', 'demo-garment-shoes-002']),
    suggestion(['demo-garment-dress-001', 'demo-garment-shoes-001']),
    suggestion(['demo-garment-outerwear-001', 'demo-garment-top-002', 'demo-garment-bottom-002']),
  ];
  const normalized = normalizeSuggestions(raw, fixtureGarments, { userId: 'demo-user-001' });
  assert.equal(normalized.length, MAX_PROPOSALS);
  assert.equal(normalized.length, 3);
  for (const item of normalized) {
    for (const id of item.garmentIds) {
      const garment = OWN_READY.find((candidate) => candidate.id === id);
      assert.ok(garment, 'unexpected garment ' + id);
    }
  }
  assert.deepEqual(normalized[0].garmentIds, [
    'demo-garment-top-001',
    'demo-garment-bottom-001',
    'demo-garment-shoes-001',
  ]);
  assert.deepEqual(normalized[1].garmentIds, [
    'demo-garment-top-002',
    'demo-garment-bottom-002',
    'demo-garment-shoes-002',
  ]);
  assert.deepEqual(normalized[2].garmentIds, ['demo-garment-dress-001', 'demo-garment-shoes-001']);
  assert.equal(new Set(normalized.map(suggestionSignature)).size, normalized.length);
});

test('normalization rejects foreign users when a userId is provided and tolerates bad input', () => {
  const foreign = normalizeSuggestions(
    [suggestion(['demo-garment-top-001', 'demo-garment-bottom-001'])],
    fixtureGarments,
    { userId: 'other-user-002' },
  );
  assert.deepEqual(foreign, []);
  assert.deepEqual(normalizeSuggestions(null, fixtureGarments), []);
  assert.deepEqual(normalizeSuggestions([{ garmentIds: 'no-es-lista' }], fixtureGarments), []);
  const duplicated = normalizeSuggestions(
    [suggestion(['demo-garment-top-001', 'demo-garment-bottom-001']), suggestion(['demo-garment-bottom-001', 'demo-garment-top-001'])],
    fixtureGarments,
    { userId: 'demo-user-001' },
  );
  assert.equal(duplicated.length, 1);
});

test('cards include short explanation, category labels and garment images', () => {
  const normalized = normalizeSuggestions(
    [suggestion(['demo-garment-top-001', 'demo-garment-bottom-001', 'demo-garment-shoes-001'], '')],
    fixtureGarments,
    { userId: 'demo-user-001' },
  );
  const cards = buildSuggestionCards(normalized, fixtureGarments, {
    occasionLabel: 'Casual',
    moodLabel: 'Cómodo',
    userId: 'demo-user-001',
  });
  assert.equal(cards.length, 1);
  const [card] = cards;
  assert.equal(card.title, 'Look 1 · Blanco y azul');
  assert.equal(card.occasion, 'Casual');
  assert.equal(card.mood, 'Cómodo');
  assert.match(card.explanation, /^Para Casual: /);
  assert.deepEqual(
    card.garments.map((garment) => garment.label),
    ['parte de arriba', 'parte de abajo', 'calzado'],
  );
  assert.deepEqual(
    card.garments.map((garment) => garment.id),
    ['demo-garment-top-001', 'demo-garment-bottom-001', 'demo-garment-shoes-001'],
  );
  assert.ok(card.garments.every((garment) => garment.imagePath?.startsWith('demo-user-001/')));
  assert.equal(card.key, suggestionSignature(normalized[0]));
});

test('look titles are derived from the first two distinct colours', () => {
  assert.equal(lookTitle(0, []), 'Look 1');
  assert.equal(lookTitle(1, [{ colors: ['negro'] }]), 'Look 2 · Negro');
  assert.equal(
    lookTitle(2, [{ colors: ['blanco', 'blanco'] }, { colors: ['Azul', 'verde'] }]),
    'Look 3 · Blanco y azul',
  );
});

test('regenerating with the same engine output rotates the order without mutating it', () => {
  const first = suggestion(['demo-garment-top-001', 'demo-garment-bottom-001']);
  const second = suggestion(['demo-garment-top-002', 'demo-garment-bottom-002']);
  const third = suggestion(['demo-garment-dress-001', 'demo-garment-shoes-001']);
  const previous = [first, second, third];
  const rotated = mergeRegenerated(previous, [first, second, third], 1);
  assert.deepEqual(rotated, [second, third, first]);
  assert.deepEqual(previous, [first, second, third]);
  assert.deepEqual(mergeRegenerated(previous, [first, second, third], 2), [third, first, second]);
  assert.equal(sameSuggestionSet(previous, [third, second, first]), true);
  assert.equal(sameSuggestionSet(previous, [first, second]), false);

  const fresh = [
    suggestion(['demo-garment-top-002', 'demo-garment-bottom-001']),
    second,
    first,
  ];
  const merged = mergeRegenerated(previous, fresh, 1);
  assert.deepEqual(merged, fresh);
  assert.deepEqual(rotateSuggestions([1, 2, 3], 0), [1, 2, 3]);
  assert.deepEqual(rotateSuggestions([1], 4), [1]);
});

test('insufficient copy distinguishes empty, missing base and no combinations', () => {
  assert.equal(insufficientCopy('empty').title, 'Armario vacío');
  assert.match(insufficientCopy('empty').message, /vacío/);
  assert.equal(insufficientCopy('missing-base').title, 'Faltan prendas para combinar');
  assert.match(insufficientCopy('missing-base').message, /parte de arriba|vestido/);
  assert.equal(
    insufficientCopy('no-combinations').title,
    'No hay suficientes prendas para formar 3 looks',
  );
  assert.equal(insufficientCopy('empty', 'Mensaje propio').message, 'Mensaje propio');
});

test('only public or local URIs are treated as displayable garment images', () => {
  assert.equal(isDisplayableImagePath('https://cdn.example.com/a.png'), true);
  assert.equal(isDisplayableImagePath('file:///tmp/a.png'), true);
  assert.equal(isDisplayableImagePath('data:image/png;base64,AAAA'), true);
  assert.equal(isDisplayableImagePath('demo-user-001/demo-garment-top-001.png'), false);
  assert.equal(isDisplayableImagePath(undefined), false);
});
