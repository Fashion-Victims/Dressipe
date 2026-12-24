export const colors = {
  primary: '#96CDD0',
  onPrimary: '#1E2A2B',
  ink: '#1E2A2B',
  muted: '#546162',
  surface: '#F6F7F5',
  card: '#FFFFFF',
  tint: '#EBF5F5',
  outline: '#BCC9CA',
  outlineVariant: '#E2E8E8',
  controlBorder: '#6F8284',
  error: '#AE2B33',
  errorBg: '#FBEDEE',
  warning: '#7a5410',
  warningBg: '#FBF3E6',
  success: '#3f6b2f',
  successBg: '#EEF6EA',
  summerSun: '#EDE35B',
  jasmineGreen: '#8FC658',
  fruitDove: '#C06378',
  bajaBlue: '#626EA9',
} as const;

export type ThemeColors = typeof colors;

export const spacing = {
  xs: 4,
  sm: 8,
  bento: 12,
  md: 16,
  page: 20,
  lg: 24,
  xl: 32,
  section: 40,
} as const;

export const radius = {
  sm: 8,
  default: 14,
  md: 16,
  lg: 20,
  xl: 28,
  card: 28,
  full: 9999,
} as const;

export const typography = {
  displayLgMobile: { fontSize: 28, lineHeight: 36, fontWeight: '700', letterSpacing: -0.3 },
  headlineLgMobile: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.2 },
  headlineMd: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.1 },
  titleMd: { fontSize: 16, lineHeight: 24, fontWeight: '500', letterSpacing: 0 },
  bodyLg: { fontSize: 16, lineHeight: 26, fontWeight: '400', letterSpacing: 0 },
  bodyMd: { fontSize: 14, lineHeight: 22, fontWeight: '400', letterSpacing: 0 },
  bodySm: { fontSize: 12, lineHeight: 18, fontWeight: '400', letterSpacing: 0.1 },
  labelLg: { fontSize: 15, lineHeight: 20, fontWeight: '700', letterSpacing: 0 },
  labelMd: { fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: 0.1 },
  labelSm: { fontSize: 11, lineHeight: 16, fontWeight: '500', letterSpacing: 0.2 },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Lato (Stitch and Figma font). One family name per file; loaded by the root layout. */
export const fonts = { regular: 'Lato-Regular', bold: 'Lato-Bold' } as const;

export const fontFamily: string = fonts.regular;

/** Lato has no medium or semibold here: up to 500 is Regular (as in Figma), from 600 is Bold. */
export function fontForWeight(weight?: string | number): string {
  return weight === 'bold' || Number(weight) >= 600 ? fonts.bold : fonts.regular;
}

export const touchTarget = 44;
