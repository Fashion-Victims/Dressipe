// Live demo (23/12): the look name came pre-filled («Mi prueba virtual») and «Tu look» had no way
// back to the wardrobe. The field now starts empty with the suggestion as a grey example.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (file) =>
  readFileSync(new URL('../../src/features/lookbook/' + file, import.meta.url), 'utf8');

test('the look name starts empty and the suggestion is only the placeholder', () => {
  const sheet = source('SaveLookSheet.tsx');
  assert.match(sheet, /useState\(''\)/);
  assert.doesNotMatch(sheet, /useState\(typeof input\?\.suggestedName/);
  assert.match(sheet, /placeholder=\{'Por ejemplo: ' \+ suggestion\}/);
  assert.match(sheet, /disabled=\{busy \|\| !name\.trim\(\)\}/);
});

test('«Tu look» has a «Volver al armario» button that replaces the route with /wardrobe', () => {
  const detail = source('LookDetailScreen.tsx');
  assert.match(detail, /label="Volver al armario" onPress=\{\(\) => router\.replace\('\/wardrobe'\)\}/);
  assert.match(detail, /import \{ router, useLocalSearchParams \} from 'expo-router'/);
});
