import { colors } from './theme.ts';

export function relativeLuminance(hex: string): number {
  const value = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(value)) throw new TypeError('invalid hex colour: ' + hex);
  const channels = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255);
  const [r, g, b] = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

export type ContrastCheck = {
  name: string;
  foreground: string;
  background: string;
  minimum: number;
};

export const TEXT_CONTRAST_CHECKS: ContrastCheck[] = [
  {
    name: 'primary text on button',
    foreground: colors.onPrimary,
    background: colors.primary,
    minimum: 4.5,
  },
  { name: 'ink on card', foreground: colors.ink, background: colors.card, minimum: 4.5 },
  { name: 'muted on surface', foreground: colors.muted, background: colors.surface, minimum: 4.5 },
  { name: 'muted on card', foreground: colors.muted, background: colors.card, minimum: 4.5 },
  { name: 'ink on tint', foreground: colors.onPrimary, background: colors.tint, minimum: 4.5 },
  {
    name: 'error on error surface',
    foreground: colors.error,
    background: colors.errorBg,
    minimum: 4.5,
  },
  {
    name: 'warning on warning surface',
    foreground: colors.warning,
    background: colors.warningBg,
    minimum: 4.5,
  },
  {
    name: 'success on success surface',
    foreground: colors.success,
    background: colors.successBg,
    minimum: 4.5,
  },
];

/** WCAG 1.4.11 non-text contrast for control boundaries and selected states (>= 3:1). */
export const UI_CONTRAST_CHECKS: ContrastCheck[] = [
  {
    name: 'control border on card',
    foreground: colors.controlBorder,
    background: colors.card,
    minimum: 3,
  },
  {
    name: 'control border on surface',
    foreground: colors.controlBorder,
    background: colors.surface,
    minimum: 3,
  },
  {
    name: 'control border on tint',
    foreground: colors.controlBorder,
    background: colors.tint,
    minimum: 3,
  },
  { name: 'selected border on card', foreground: colors.ink, background: colors.card, minimum: 3 },
  {
    name: 'selected border on primary',
    foreground: colors.ink,
    background: colors.primary,
    minimum: 3,
  },
];

export function failingUiContrastChecks(
  checks: ContrastCheck[] = UI_CONTRAST_CHECKS,
): ContrastCheck[] {
  return checks.filter(
    (check) => contrastRatio(check.foreground, check.background) < check.minimum,
  );
}

export function failingContrastChecks(
  checks: ContrastCheck[] = TEXT_CONTRAST_CHECKS,
): ContrastCheck[] {
  return checks.filter(
    (check) => contrastRatio(check.foreground, check.background) < check.minimum,
  );
}
