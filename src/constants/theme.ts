import '@/global.css';

import { Platform } from 'react-native';

/**
 * Paleta Dark-First (estilo Linear / Whoop / Apple Health):
 * fundo profundo, superfícies com borda sutil e acentos calmos.
 */
const DARK = {
  text: '#F4F6FA',
  background: '#0B0D11',
  backgroundElement: '#14171F',
  backgroundSelected: '#1E2330',
  border: '#232836',
  textSecondary: '#8B93A7',
  accent: '#637BFF',
  accentSoft: 'rgba(99, 123, 255, 0.16)',
  foco: '#818CF8',
  corpo: '#2DD4BF',
  consistencia: '#FBBF24',
  energiaAlta: '#2DD4BF',
  energiaMedia: '#FBBF24',
  energiaBaixa: '#94A3B8',
} as const;

export const Colors = {
  light: DARK,
  dark: DARK,
} as const;

export type ThemeColor = keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 20,
  five: 28,
  six: 48,
} as const;

export const BottomTabInset = Platform.select({ ios: 56, android: 76, web: 76 }) ?? 72;
export const MaxContentWidth = 680;
