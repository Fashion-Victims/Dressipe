import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  colors,
  fontFamily,
  fontForWeight,
  radius,
  spacing,
  touchTarget,
  typography,
} from '../../src/ui/theme.ts';
import {
  TEXT_CONTRAST_CHECKS,
  UI_CONTRAST_CHECKS,
  contrastRatio,
  failingContrastChecks,
  failingUiContrastChecks,
} from '../../src/ui/a11y.ts';

const source = (file) => readFileSync(new URL('../../src/ui/' + file, import.meta.url), 'utf8');

test('tokens match the Stitch design system', () => {
  assert.equal(colors.primary, '#96CDD0');
  assert.equal(colors.onPrimary, '#1E2A2B');
  assert.equal(colors.surface, '#F6F7F5');
  assert.equal(colors.card, '#FFFFFF');
  assert.equal(colors.tint, '#EBF5F5');
  assert.equal(colors.outline, '#BCC9CA');
  assert.equal(colors.controlBorder, '#6F8284');
  assert.equal(colors.error, '#AE2B33');

  assert.equal(spacing.bento, 12);
  assert.equal(spacing.md, 16);
  assert.equal(spacing.page, 20);
  assert.equal(radius.lg, 20);
  assert.equal(radius.card, 28);
  assert.equal(radius.full, 9999);

  assert.equal(typography.displayLgMobile.fontSize, 28);
  assert.equal(typography.displayLgMobile.lineHeight, 36);
  assert.equal(typography.headlineMd.fontSize, 20);
  assert.equal(typography.bodyMd.fontSize, 14);
  assert.equal(typography.labelMd.fontSize, 13);
  assert.equal(fontFamily, 'Lato-Regular');
});

test('Lato: up to medium is Regular and from semibold is Bold, as in Figma', () => {
  for (const weight of [undefined, 'normal', '400', '500', 500]) {
    assert.equal(fontForWeight(weight), 'Lato-Regular');
  }
  for (const weight of ['600', '700', 'bold', 700]) {
    assert.equal(fontForWeight(weight), 'Lato-Bold');
  }
});

test('screens use the Lato Text and TextInput, not the React Native ones', () => {
  const root = new URL('../../src/', import.meta.url);
  // Text.tsx wraps the native ones; the profile input sets the font token itself.
  const allowed = [
    'ui/Text.tsx',
    'components/placeholder-screen.tsx',
    'features/account/ProfileScreen.tsx',
  ];
  // readdirSync returns OS separators; the allowlist is written with '/'.
  const offenders = readdirSync(root, { recursive: true })
    .map((file) => String(file).replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.tsx') && !allowed.includes(file))
    .filter((file) => {
      const native = /import \{([^}]*)\} from 'react-native';/.exec(
        readFileSync(new URL(file, root), 'utf8'),
      );
      return native && /\bText(Input)?\b(?! as)/.test(native[1].replace(/type \w+/g, ''));
    });
  assert.deepEqual(offenders, []);
});

test('every token text pair meets WCAG AA', () => {
  assert.equal(failingContrastChecks().length, 0);
  for (const check of TEXT_CONTRAST_CHECKS) {
    assert.ok(contrastRatio(check.foreground, check.background) >= check.minimum, check.name);
  }
});

test('control boundaries and selected states meet WCAG 1.4.11 (3:1)', () => {
  assert.equal(failingUiContrastChecks().length, 0);
  for (const check of UI_CONTRAST_CHECKS) {
    assert.ok(contrastRatio(check.foreground, check.background) >= check.minimum, check.name);
  }
  assert.ok(
    contrastRatio(colors.outlineVariant, colors.card) < 3,
    'weak outline is decorative only',
  );
});

test('touch targets are at least 44x44', () => {
  assert.ok(touchTarget >= 44);
});

test('base components expose focus, disabled/loading and accessible roles', () => {
  const components = source('components.tsx');
  for (const name of ['Button', 'Chip', 'Card', 'StatusBanner', 'AppText']) {
    assert.match(components, new RegExp('export function ' + name));
  }
  assert.match(components, /accessibilityRole="button"/);
  assert.match(components, /accessibilityLabel/);
  assert.match(components, /accessibilityState=\{\{ disabled: inactive, busy: loading \}\}/);
  assert.match(components, /onFocus=\{\(\) => setFocused\(true\)\}/);
  assert.match(components, /borderColor: focused \? colors\.ink/);
  assert.match(components, /ActivityIndicator/);
  assert.match(components, /minHeight: Math\.max\(48, touchTarget\)/);
  assert.match(components, /minHeight: touchTarget/);
  assert.match(components, /colors\.controlBorder/);
  assert.match(
    components,
    /borderColor: focused \|\| selected \? colors\.ink : colors\.controlBorder/,
  );
});

test('status is not conveyed by colour alone', () => {
  const components = source('components.tsx');
  assert.match(
    components,
    /accessibilityRole=\{tone === 'error' \|\| tone === 'warning' \? 'alert'/,
  );
  assert.match(components, /accessibilityLiveRegion="polite"/);
  assert.match(components, /Ionicons name=\{palette\.icon\}/);
});

test('the public ui entrypoint re-exports the tokens, a11y helpers and components', () => {
  const index = source('index.ts');
  assert.match(index, /export \* from '\.\/theme\.ts'/);
  assert.match(index, /export \* from '\.\/a11y\.ts'/);
  assert.match(index, /export \* from '\.\/components\.tsx'/);
});
