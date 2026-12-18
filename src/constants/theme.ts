import '@/global.css';

import { Platform } from 'react-native';

/**
 * Paletas Claro e Escuro (referências Linear + Things 3 + Structured):
 * superfícies em camadas sutis com borda hairline e contraste WCAG AA.
 */
const LIGHT = {
  text: '#111827',
  background: '#F6F7F9',
  backgroundElement: '#FFFFFF',
  backgroundSelected: '#ECEEF4',
  border: 'rgba(15, 23, 42, 0.09)',
  borderFocus: 'rgba(15, 23, 42, 0.22)',
  textSecondary: '#525D73',
  accent: '#4358D6',
  accentText: '#3B4EC7',
  accentSoft: 'rgba(67, 88, 214, 0.11)',
  onAccent: '#FFFFFF',
  foco: '#4F46E5',
  corpo: '#0D7F6E',
  onCorpo: '#FFFFFF',
  consistencia: '#D97706',
  erro: '#DC2626',
  erroSoft: 'rgba(220, 38, 38, 0.10)',
  energiaAlta: '#0D7F6E',
  energiaMedia: '#D97706',
  energiaBaixa: '#64748B',
} as const;

const DARK = {
  text: '#F4F6FA',
  background: '#0B0D11',
  backgroundElement: '#12151C',
  backgroundSelected: '#1A1F2B',
  border: 'rgba(255, 255, 255, 0.08)',
  borderFocus: 'rgba(255, 255, 255, 0.16)',
  textSecondary: '#8E97AB',
  accent: '#4E67EB',
  accentText: '#8DA2FF',
  accentSoft: 'rgba(78, 103, 235, 0.16)',
  onAccent: '#FFFFFF',
  foco: '#818CF8',
  corpo: '#2DD4BF',
  onCorpo: '#06201C',
  consistencia: '#FBBF24',
  erro: '#F87171',
  erroSoft: 'rgba(248, 113, 113, 0.14)',
  energiaAlta: '#2DD4BF',
  energiaMedia: '#FBBF24',
  energiaBaixa: '#94A3B8',
} as const;

export const Colors = {
  light: LIGHT,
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

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  md: 12,
  three: 16,
  four: 20,
  five: 28,
  six: 48,
} as const;

export const BottomTabInset = Platform.select({ ios: 56, android: 72, web: 72 }) ?? 72;
export const MaxContentWidth = 680;
