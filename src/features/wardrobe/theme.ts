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
  error: '#AE2B33',
  errorBg: '#FBEDEE',
  warning: '#7a5410',
  warningBg: '#FBF3E6',
  summerSun: '#EDE35B',
  jasmineGreen: '#8FC658',
  fruitDove: '#C06378',
  bajaBlue: '#626EA9',
} as const;

export type ThemeColors = typeof colors;
