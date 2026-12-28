import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { colors } from '../../src/ui/theme.ts';
import { contrastRatio } from '../../src/ui/a11y.ts';

const source = (file) =>
  readFileSync(new URL('../../src/features/outfits/' + file, import.meta.url), 'utf8');

const SCREENS = ['TodayScreen.tsx', 'WhatToWearScreen.tsx', 'SuggestionsScreen.tsx', 'OutfitDetailScreen.tsx'];

// Opening JSX tags of <Pressable ...>; stops at the first '>' that is not part of
// an arrow function ('=>') inside an attribute such as onPress={() => ...}.
const pressableTags = (text) => text.match(/<Pressable\b[^]*?(?<!=>)>/g) ?? [];

// US-17.7 / #92: static accessibility evidence for C screens (4, 9-11).
// Heuristic guard only; does not replace manual screen-reader/focus testing.

test('C screens expose accessible roles, labels and states', () => {
  for (const file of SCREENS) {
    const text = source(file);
    assert.match(text, /accessibilityRole=/, file + ' lacks accessibilityRole');
    assert.match(text, /accessibilityLabel|accessibilityRole="header"/, file + ' lacks labels/headers');
  }
  assert.match(source('WhatToWearScreen.tsx'), /accessibilityState=\{\{ selected \}\}/);
  assert.match(source('WhatToWearScreen.tsx'), /accessibilityState=\{\{ disabled: !canSuggest \}\}/);
  assert.match(source('SuggestionsScreen.tsx'), /Regenerando|Regenerar propuestas/);
  const detail = source('OutfitDetailScreen.tsx');
  assert.match(detail, /accessibilityState=\{\{ disabled: !canOpen, expanded: active \}\}/);
  assert.match(detail, /accessibilityState=\{\{ disabled: busy(, busy: saving)? \}\}/);
});

test('C primary actions declare touch-target sizes (>=44px)', () => {
  const whatToWear = source('WhatToWearScreen.tsx');
  assert.match(whatToWear, /minHeight: 54/);
  assert.match(whatToWear, /minHeight: 48/);
  assert.match(whatToWear, /width: 44,\s*height: 44/); // weather edit icon target
  assert.match(source('SuggestionsScreen.tsx'), /minHeight: 48/);
  const detail = source('OutfitDetailScreen.tsx');
  assert.match(detail, /minHeight: touchTarget|minHeight: 44/);
  assert.match(detail, /minHeight: 48/);
  assert.match(source('TodayScreen.tsx'), /minHeight: 48|paddingVertical: 12/);
});

test('C screens expose loading/error/empty semantics', () => {
  assert.match(source('TodayScreen.tsx'), /Cargando tu portada/);
  assert.match(source('TodayScreen.tsx'), /No se ha podido cargar/);
  assert.match(source('WhatToWearScreen.tsx'), /Cargando tu armario/);
  assert.match(source('WhatToWearScreen.tsx'), /No se ha podido cargar/);
  assert.match(source('SuggestionsScreen.tsx'), /creatingLooksCopy\(looks\)/);
  assert.doesNotMatch(
    source('SuggestionsScreen.tsx'),
    /Creando tus 3 looks/,
    'loading copy must not promise 3 looks when the wardrobe allows fewer',
  );
  assert.match(source('SuggestionsScreen.tsx'), /No se ha podido cargar tus datos|No se ha podido guardar el outfit/);
  assert.match(source('OutfitDetailScreen.tsx'), /Abriendo tu look|Detalle de outfit/);
  assert.match(source('OutfitDetailScreen.tsx'), /No se ha podido cargar el outfit/);
  assert.match(source('OutfitDetailScreen.tsx'), /StatusBanner/);
});

test('C control borders meet WCAG 1.4.11 (3:1) instead of using the decorative outlineVariant', () => {
  // colors.outlineVariant is intentionally decorative (see tests/ui/tokens.test.mjs);
  // borders that delimit a control must use the standard controlBorder token.
  const ratio = contrastRatio(colors.controlBorder, colors.card);
  assert.ok(ratio >= 3, 'controlBorder on card = ' + ratio.toFixed(2) + ':1');
  for (const file of SCREENS) {
    assert.doesNotMatch(
      source(file),
      /borderColor:\s*colors\.outlineVariant/,
      file + ' draws a control border with the decorative outlineVariant',
    );
  }
});

test('every Pressable in C screens declares a role and an accessibility label', () => {
  for (const file of SCREENS) {
    const tags = pressableTags(source(file));
    assert.ok(tags.length > 0, file + ' has no Pressable');
    for (const tag of tags) {
      const firstLine = tag.split('\n')[0];
      assert.match(tag, /accessibilityRole=/, file + ': Pressable without role → ' + firstLine.trim());
      assert.match(
        tag,
        /accessibilityLabel=/,
        file + ': Pressable without label → ' + firstLine.trim(),
      );
    }
  }
});
