import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeFilterCount,
  deriveFacets,
  filterGarments,
  toggleInList,
} from '../../src/features/wardrobe/filter.ts';

const user = 'demo-user-001';
const garment = (id, changes = {}) => ({
  id,
  userId: user,
  name: changes.name ?? id,
  imagePath: user + '/' + id + '.png',
  category: changes.category ?? 'top',
  colors: changes.colors ?? ['blanco'],
  seasons: changes.seasons ?? ['verano'],
  styleTags: changes.styleTags ?? ['casual'],
  tryonable: true,
  status: changes.status ?? 'ready',
  archived: changes.archived,
});

const wardrobe = [
  garment('tee', {
    name: 'Camiseta blanca',
    category: 'top',
    colors: ['blanco'],
    seasons: ['verano'],
    styleTags: ['básico'],
  }),
  garment('shirt', {
    name: 'Camisa azul',
    category: 'top',
    colors: ['azul'],
    seasons: ['otoño'],
    styleTags: ['formal'],
  }),
  garment('jeans', {
    name: 'Vaquero',
    category: 'bottom',
    colors: ['azul'],
    seasons: ['otoño', 'invierno'],
    styleTags: ['diario'],
  }),
  garment('dress', {
    name: 'Vestido rosa',
    category: 'dress',
    colors: ['rosa'],
    seasons: ['verano'],
    styleTags: ['fiesta'],
  }),
  garment('archived', {
    name: 'Jersey',
    category: 'top',
    colors: ['gris'],
    seasons: ['invierno'],
    archived: true,
  }),
  garment('pending', {
    name: 'Aún procesando',
    category: 'shoes',
    colors: ['negro'],
    status: 'pending',
  }),
];

const ids = (items) => items.map((item) => item.id);

test('archived and pending garments never appear in the wardrobe', () => {
  assert.deepEqual(ids(filterGarments(wardrobe)), ['tee', 'shirt', 'jeans', 'dress']);
});

test('category filter is exclusive and combines with the other filters', () => {
  assert.deepEqual(ids(filterGarments(wardrobe, { category: 'top' })), ['tee', 'shirt']);
  assert.deepEqual(ids(filterGarments(wardrobe, { category: 'bottom' })), ['jeans']);
  assert.deepEqual(ids(filterGarments(wardrobe, { category: 'top', colors: ['azul'] })), ['shirt']);
});

test('color and season filters match any of the selected values', () => {
  assert.deepEqual(ids(filterGarments(wardrobe, { colors: ['azul'] })), ['shirt', 'jeans']);
  assert.deepEqual(ids(filterGarments(wardrobe, { colors: ['rosa', 'blanco'] })), ['tee', 'dress']);
  assert.deepEqual(ids(filterGarments(wardrobe, { seasons: ['invierno'] })), ['jeans']);
});

test('search is accent and case insensitive across names, colors and tags', () => {
  assert.deepEqual(ids(filterGarments(wardrobe, { query: 'BÁSICO' })), ['tee']);
  assert.deepEqual(ids(filterGarments(wardrobe, { query: 'vestido' })), ['dress']);
  assert.deepEqual(ids(filterGarments(wardrobe, { query: 'azul' })), ['shirt', 'jeans']);
  assert.deepEqual(ids(filterGarments(wardrobe, { query: 'inexistente' })), []);
});

test('facets are unique, sorted and exclude hidden garments', () => {
  const facets = deriveFacets(wardrobe);
  assert.deepEqual(facets.categories, ['top', 'bottom', 'dress']);
  assert.deepEqual(facets.colors, ['azul', 'blanco', 'rosa']);
  assert.deepEqual(facets.seasons, ['invierno', 'otoño', 'verano']);
});

test('toggle and counters help the UI show active filters', () => {
  assert.deepEqual(toggleInList(undefined, 'azul'), ['azul']);
  assert.deepEqual(toggleInList(['azul', 'rosa'], 'azul'), ['rosa']);
  assert.equal(activeFilterCount({}), 0);
  assert.equal(
    activeFilterCount({ category: 'top', colors: ['azul'], seasons: [], query: '  ' }),
    2,
  );
});
