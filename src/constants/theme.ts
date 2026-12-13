/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

/**
 * Paleta do Ritmo: tons calmos, sem vermelho de alerta.
 * - accent: ação principal
 * - foco / corpo / consistencia: as 3 barras de evolução
 * - energiaAlta / energiaMedia / energiaBaixa: modos do dia
 */
export const Colors = {
  light: {
    text: '#1B1D22',
    background: '#F7F6F2',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#ECEAE3',
    textSecondary: '#6B6F78',
    accent: '#4F6BED',
    accentSoft: '#E4E9FD',
    foco: '#6C63FF',
    corpo: '#2BA88B',
    consistencia: '#E0A33B',
    energiaAlta: '#2BA88B',
    energiaMedia: '#E0A33B',
    energiaBaixa: '#8C8FA3',
  },
  dark: {
    text: '#F2F1EC',
    background: '#121317',
    backgroundElement: '#1C1E24',
    backgroundSelected: '#272A31',
    textSecondary: '#A3A7B0',
    accent: '#7C93F5',
    accentSoft: '#232A45',
    foco: '#8F88FF',
    corpo: '#45C4A5',
    consistencia: '#F0BC5E',
    energiaAlta: '#45C4A5',
    energiaMedia: '#F0BC5E',
    energiaBaixa: '#9EA1B5',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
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
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
