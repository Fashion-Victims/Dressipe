import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TEXT_CONTRAST_CHECKS,
  UI_CONTRAST_CHECKS,
  contrastRatio,
  failingContrastChecks,
  failingUiContrastChecks,
  relativeLuminance,
} from '../../src/features/wardrobe/a11y.ts';

const source = (file) =>
  readFileSync(new URL('../../src/features/wardrobe/' + file, import.meta.url), 'utf8');

test('all text colour pairs used by screens meet WCAG AA (4.5:1)', () => {
  assert.equal(failingContrastChecks().length, 0);
  for (const check of TEXT_CONTRAST_CHECKS) {
    const ratio = contrastRatio(check.foreground, check.background);
    assert.ok(ratio >= check.minimum, check.name + ' = ' + ratio.toFixed(2));
  }
  assert.ok(Math.abs(relativeLuminance('#FFFFFF') - 1) < 1e-9);
});

test('the contrast helper detects failing pairs instead of always passing', () => {
  const failing = failingContrastChecks([
    { name: 'low', foreground: '#BBBBBB', background: '#FFFFFF', minimum: 4.5 },
  ]);
  assert.equal(failing.length, 1);
});

test('screens expose accessible roles and labels', () => {
  for (const file of [
    'WardrobeScreen.tsx',
    'AddGarmentScreen.tsx',
    'GarmentTagsScreen.tsx',
    'GarmentDetailScreen.tsx',
  ]) {
    const text = source(file);
    assert.match(text, /accessibility(Label|Role)/, file + ' lacks accessibility props');
  }
  const ui = source('ui.tsx');
  assert.match(ui, /accessibilityRole="button"/);
  assert.match(ui, /accessibilityLabel/);
  assert.match(ui, /accessibilityState/);
});

test('interactive controls declare at least 44px touch targets', () => {
  const ui = source('ui.tsx');
  assert.match(ui, /minHeight: 44/);
  assert.match(ui, /minHeight: 48/);
  const detail = source('GarmentDetailScreen.tsx');
  assert.match(detail, /width: 44/);
  const add = source('AddGarmentScreen.tsx');
  assert.match(add, /minHeight: 52/);
});

test('wardrobe controls meet non-text contrast (WCAG 1.4.11) and native-safe pressed styles', () => {
  assert.equal(failingUiContrastChecks().length, 0);
  for (const check of UI_CONTRAST_CHECKS) {
    assert.ok(contrastRatio(check.foreground, check.background) >= check.minimum, check.name);
  }
  const ui = source('ui.tsx');
  assert.match(ui, /colors\.controlBorder/);
  assert.match(ui, /borderColor: focused \|\| selected \? colors\.ink : colors\.controlBorder/);
  assert.doesNotMatch(ui, /style=\{\(\{ pressed \}\)/);
  const add = source('AddGarmentScreen.tsx');
  assert.match(add, /onPressIn=/);
  assert.match(add, /colors\.controlBorder/);
  assert.doesNotMatch(add, /style=\{\(\{ pressed \}\)/);
});
