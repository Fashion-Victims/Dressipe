// QA 24/12 (bloque C, fallo 4): la carga decía «Creando tus 3 looks…» con 3 esqueletos fijos
// aunque el armario solo permitiera 2 (o 1). El número real se calcula con `maxLooksFor`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import { fixtureGarments } from '../../src/features/outfits/fixtures.ts';
import {
  createFixtureSuggestionsDeps,
  loadOwnWardrobe,
  maxLooksFor,
} from '../../src/features/outfits/useSuggestionsScreen.ts';
import { creatingLooksCopy } from '../../src/features/outfits/whatToWearModel.ts';

const read = (path) => plainSource(readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8'));
const USER = 'demo-user-001';

const own = (category, id) => {
  const base = fixtureGarments.find(
    (garment) => garment.userId === USER && garment.category === category,
  );
  assert.ok(base, 'fixture with category ' + category);
  return { ...structuredClone(base), id };
};

test('the loading copy and the skeleton count follow the real number of possible looks', () => {
  assert.equal(creatingLooksCopy(1), 'Creando tu look…');
  assert.equal(creatingLooksCopy(2), 'Creando tus 2 looks…');
  assert.equal(creatingLooksCopy(3), 'Creando tus 3 looks…');
});

test('a wardrobe with two possible looks never promises three during loading', async () => {
  const deps = createFixtureSuggestionsDeps({
    loadProfile: async () => ({ userId: USER, city: null }),
    listGarments: async () => [own('top', 't1'), own('top', 't2'), own('bottom', 'b1')],
  });
  const wardrobe = await loadOwnWardrobe(deps);
  const possible = maxLooksFor(wardrobe);
  assert.equal(possible, 2, 'two tops and one bottom make two looks');
  assert.equal(creatingLooksCopy(possible), 'Creando tus 2 looks…');

  // El hook publica el recuento pronto y la ruta se lo pasa a la pantalla de carga.
  const hook = read('features/outfits/useSuggestionsScreen.ts');
  assert.match(hook, /looks: maxLooksFor\(wardrobe\)/);
  const screen = read('features/outfits/SuggestionsScreen.tsx');
  assert.doesNotMatch(screen, /Creando tus 3 looks/, 'the copy must not hardcode three looks');
  assert.match(
    screen,
    /looks !== undefined \? creatingLooksCopy\(looks\) : 'Preparando tus looks…'/,
  );
  assert.match(screen, /Array\.from\(\{ length: looks \}/, 'one skeleton per possible look');
  assert.match(screen, /export function SuggestionsLoading\(\{ looks \}: \{ looks\?: number \}\)/);
  assert.match(
    read('app/outfits/suggestions.tsx'),
    /<SuggestionsLoading looks=\{state\.looks\} \/>/,
  );
});
