// Live demo (23/12): the look name came pre-filled («Mi prueba virtual») and «Tu look» had no way
// back to the wardrobe. The field now starts empty with the suggestion as a grey example.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';

const source = (file) =>
  plainSource(readFileSync(new URL('../../src/features/lookbook/' + file, import.meta.url), 'utf8'));

test('the look name starts empty, shows the suggestion in grey and keeps it if left empty', () => {
  const sheet = source('SaveLookSheet.tsx');
  assert.match(sheet, /useState\(''\)/);
  assert.doesNotMatch(sheet, /useState\(typeof input\?\.suggestedName/);
  assert.match(sheet, /placeholder=\{suggestion \|\| 'Por ejemplo: Un sábado sin planes'\}/);
  // CI (verify-live-session-web.mjs) saves without typing: the suggestion becomes the name.
  assert.match(sheet, /const finalName = name\.trim\(\) \|\| suggestion;/);
  assert.match(sheet, /name: finalName/);
  assert.match(sheet, /disabled=\{busy \|\| !finalName\}/);
});

test('«Tu look» has a «Volver al armario» button that replaces the route with /wardrobe', () => {
  const detail = source('LookDetailScreen.tsx');
  assert.match(detail, /label="Volver al armario" onPress=\{\(\) => router\.replace\('\/wardrobe'\)\}/);
  assert.match(detail, /import \{ router, useLocalSearchParams \} from 'expo-router'/);
});
