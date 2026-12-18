import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { usePreferenciaTema } from '@/stores/tema';

function subscribe(onStoreChange: () => void) {
  const subscription = Appearance.addChangeListener(onStoreChange);
  return () => subscription.remove();
}

export function useColorScheme(): 'light' | 'dark' {
  const modo = usePreferenciaTema((s) => s.modo);
  const sistema = useSyncExternalStore(subscribe, Appearance.getColorScheme, () => 'light');
  if (modo === 'claro') return 'light';
  if (modo === 'escuro') return 'dark';
  return sistema === 'dark' ? 'dark' : 'light';
}
