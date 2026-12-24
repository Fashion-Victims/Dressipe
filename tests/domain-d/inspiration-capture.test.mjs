// Live demo (24/12): a capture could not be cropped to one garment, and the demo-only example card
// was shown in live mode, where it always failed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plainSource } from '../ui/plainSource.mjs';
import { FULL_CROP, MAX_SIDE, MIN_CROP, cropPixels, dragCrop, fitImage, fitLongestSide } from '../../src/features/inspiration/captureCrop.ts';

const source = (file) => plainSource(readFileSync(new URL('../../src/features/inspiration/' + file, import.meta.url), 'utf8'));
const near = (actual, expected) => {
  for (const key of Object.keys(expected)) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, key + ': ' + actual[key]);
};

test('«Subir una captura» is the only upload button and always leads to the crop step', () => {
  const screen = source('InspirationScreen.tsx');
  assert.match(screen, /label=\{image \? 'Cambiar captura seleccionada' : 'Subir una captura'\} onPress=\{\(\) => void pickImage\(\)\}/);
  assert.match(screen, /setCapture\(await pickCapture\(\)\)/);
  assert.match(screen, /\{capture && <CropCapture capture=\{capture\}/);
  assert.doesNotMatch(screen, /Recortar una prenda/);
});

test('cropping is optional: the frame starts on the whole image', () => {
  assert.match(source('CropCapture.tsx'), /useState<Crop>\(FULL_CROP\)/);
  assert.deepEqual(cropPixels(FULL_CROP, { width: 1170, height: 2532 }), { originX: 0, originY: 0, width: 1170, height: 2532 });
});

test('corners and frame can be dragged without leaving the image or collapsing', () => {
  near(dragCrop(FULL_CROP, 'topLeft', 0.2, 0.3), { x: 0.2, y: 0.3, width: 0.8, height: 0.7 });
  near(dragCrop(FULL_CROP, 'bottomRight', -0.5, -0.25), { x: 0, y: 0, width: 0.5, height: 0.75 });
  near(dragCrop(FULL_CROP, 'topRight', -0.4, 0.1), { x: 0, y: 0.1, width: 0.6, height: 0.9 });
  near(dragCrop(FULL_CROP, 'bottomLeft', 0.4, -0.1), { x: 0.4, y: 0, width: 0.6, height: 0.9 });
  near(dragCrop(FULL_CROP, 'topLeft', 5, 5), { x: 1 - MIN_CROP, y: 1 - MIN_CROP, width: MIN_CROP, height: MIN_CROP });
  near(dragCrop(FULL_CROP, 'bottomRight', 5, 5), FULL_CROP);
  const half = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };
  near(dragCrop(half, 'move', 0.1, -0.1), { ...half, x: 0.35, y: 0.15 });
  near(dragCrop(half, 'move', 9, -9), { ...half, x: 0.5, y: 0 });
});

test('the crop is measured in pixels inside the image and large captures are reduced', () => {
  const crop = cropPixels({ x: 0.333, y: 0.5, width: 0.667, height: 0.5 }, { width: 101, height: 77 });
  assert.ok(crop.originX + crop.width <= 101 && crop.originY + crop.height <= 77);
  assert.deepEqual(fitImage({ width: 1000, height: 2000 }, { width: 300, height: 400 }), { width: 200, height: 400 });
  assert.equal(fitLongestSide({ width: 1170, height: MAX_SIDE }), null);
  assert.deepEqual(fitLongestSide({ width: 3024, height: 4032 }), { height: MAX_SIDE });
  assert.deepEqual(fitLongestSide({ width: 4032, height: 3024 }), { width: MAX_SIDE });
});

test('the chosen crop is previewed before it is analysed', () => {
  const screen = source('InspirationScreen.tsx');
  assert.match(screen, /setPreview\(cropped\.uri\)/);
  assert.match(screen, /source=\{\{ uri: preview \}\}/);
});

test('the illustrated example is only shown in demo mode', () => {
  const screen = source('InspirationScreen.tsx');
  assert.match(screen, /getDomainRuntime\(\)\.domain\.mode === 'fixture'/);
  assert.match(screen, /\{isDemo\(\) && <View style=\{styles\.card\}>\s*<Text style=\{styles\.eyebrow\}>PRUEBA EL RECORRIDO/);
});
