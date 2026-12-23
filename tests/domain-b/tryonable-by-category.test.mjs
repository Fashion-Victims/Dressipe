// Live demo (23/12): garments added with the manual form were saved with «Prueba virtual» off,
// so the try-on screen blocked the shirt and the skirt. The switch is gone: tryonable follows
// the category (top, bottom, dress, outerwear yes; shoes, bag, accessory no).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES } from '../../src/contracts/wardrobe/index.ts';
import {
  emptyTags,
  tryonableFor,
  withDerivedTryonable,
} from '../../src/features/wardrobe/taggingMachine.ts';

const source = (file) =>
  readFileSync(new URL('../../src/features/wardrobe/' + file, import.meta.url), 'utf8');

test('tryonable follows the category for every category', () => {
  const expected = {
    top: true,
    bottom: true,
    dress: true,
    outerwear: true,
    shoes: false,
    bag: false,
    accessory: false,
  };
  assert.deepEqual(Object.keys(expected).sort(), [...CATEGORIES].sort());
  for (const category of CATEGORIES) assert.equal(tryonableFor(category), expected[category]);
});

test('manual tags start tryonable for wearable garments', () => {
  assert.equal(emptyTags().tryonable, true);
  assert.equal(emptyTags('bottom').tryonable, true);
  assert.equal(emptyTags('shoes').tryonable, false);
});

test('saved tags override a stale or wrong tryonable value', () => {
  const tags = { category: 'top', colors: ['blanco'], seasons: ['verano'], styleTags: [] };
  assert.equal(withDerivedTryonable({ ...tags, tryonable: false }).tryonable, true);
  assert.equal(
    withDerivedTryonable({ ...tags, category: 'bag', tryonable: true }).tryonable,
    false,
  );
  assert.deepEqual(withDerivedTryonable({ ...tags, tryonable: false }).colors, ['blanco']);
});

test('the tags screen has no «Prueba virtual» switch and saving derives the value', () => {
  const screen = source('GarmentTagsScreen.tsx');
  assert.doesNotMatch(screen, /Prueba virtual|Switch|setTryonable/);
  const hook = source('useGarmentTags.ts');
  assert.match(hook, /withDerivedTryonable\(parseGarmentTags\(state\.tags\)\)/);
  assert.doesNotMatch(hook, /setTryonable/);
});
