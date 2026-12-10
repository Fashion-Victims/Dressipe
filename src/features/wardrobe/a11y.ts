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
    name: 'Texto principal sobre botón',
    foreground: colors.onPrimary,
    background: colors.primary,
    minimum: 4.5,
  },
  {
    name: 'Texto principal sobre tarjeta',
    foreground: colors.ink,
    background: colors.card,
    minimum: 4.5,
  },
  {
    name: 'Texto secundario sobre fondo',
    foreground: colors.muted,
    background: colors.surface,
    minimum: 4.5,
  },
  {
    name: 'Texto secundario sobre tarjeta',
    foreground: colors.muted,
    background: colors.card,
    minimum: 4.5,
  },
  {
    name: 'Texto principal sobre tinte',
    foreground: colors.onPrimary,
    background: colors.tint,
    minimum: 4.5,
  },
  {
    name: 'Error sobre fondo de error',
    foreground: colors.error,
    background: colors.errorBg,
    minimum: 4.5,
  },
  {
    name: 'Aviso sobre fondo de aviso',
    foreground: colors.warning,
    background: colors.warningBg,
    minimum: 4.5,
  },
];

export function failingContrastChecks(
  checks: ContrastCheck[] = TEXT_CONTRAST_CHECKS,
): ContrastCheck[] {
  return checks.filter(
    (check) => contrastRatio(check.foreground, check.background) < check.minimum,
  );
}
