// Live demo (24/12): the reference photo could not be cropped to one garment, and the demo-only
// example card was shown in live mode, where it always failed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const screen = readFileSync(
  new URL('../../src/features/inspiration/InspirationScreen.tsx', import.meta.url),
  'utf8',
);

test('cropping to one garment is optional and only offered where the system supports it', () => {
  assert.match(screen, /async function pickImage\(crop = false\)/);
  assert.match(screen, /allowsEditing: crop/);
  assert.match(screen, /label=\{image \? 'Cambiar captura seleccionada' : 'Subir una captura'\} onPress=\{\(\) => void pickImage\(\)\}/);
  assert.match(screen, /Platform\.OS !== 'web' && <><Button label="Recortar una prenda" onPress=\{\(\) => void pickImage\(true\)\}/);
});

test('the chosen image is previewed before it is analysed', () => {
  assert.match(screen, /setPreview\(asset\.uri\)/);
  assert.match(screen, /source=\{\{ uri: preview \}\}/);
});

test('the illustrated example is only shown in demo mode', () => {
  assert.match(screen, /getDomainRuntime\(\)\.domain\.mode === 'fixture'/);
  assert.match(screen, /\{isDemo\(\) && <View style=\{styles\.card\}>\s*<Text style=\{styles\.eyebrow\}>PRUEBA EL RECORRIDO/);
});
