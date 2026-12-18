import { useColorScheme as useRNColorScheme } from 'react-native';

import { usePreferenciaTema } from '@/stores/tema';

export function useColorScheme(): 'light' | 'dark' {
  const modo = usePreferenciaTema((s) => s.modo);
  const sistema = useRNColorScheme();
  if (modo === 'claro') return 'light';
  if (modo === 'escuro') return 'dark';
  return sistema === 'dark' ? 'dark' : 'light';
}
