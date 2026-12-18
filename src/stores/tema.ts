import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';

export type ModoTemaPreferencia = 'escuro' | 'claro' | 'sistema';

const CHAVE_TEMA = 'lifeos_tema_v1';

function validarModo(valor: unknown): ModoTemaPreferencia {
  if (valor === 'claro' || valor === 'escuro' || valor === 'sistema') return valor;
  return 'escuro';
}

function lerInicialSincrono(): ModoTemaPreferencia {
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      return validarModo(localStorage.getItem(CHAVE_TEMA));
    }
  } catch {
    // ignora erro de storage
  }
  return 'escuro';
}

async function salvarTema(modo: ModoTemaPreferencia): Promise<void> {
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(CHAVE_TEMA, modo);
      return;
    }
    await AsyncStorage.setItem(CHAVE_TEMA, modo);
  } catch {
    // ignora erro de storage
  }
}

type EstadoTema = {
  modo: ModoTemaPreferencia;
  hidratado: boolean;
  carregar: () => Promise<void>;
  definirModo: (modo: ModoTemaPreferencia) => void;
};

let alteradoPeloUsuario = false;

export const usePreferenciaTema = create<EstadoTema>((set) => ({
  modo: lerInicialSincrono(),
  hidratado: Platform.OS === 'web',
  carregar: async () => {
    try {
      if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
        if (!alteradoPeloUsuario) {
          set({ modo: validarModo(localStorage.getItem(CHAVE_TEMA)), hidratado: true });
        }
        return;
      }
      const salvo = await AsyncStorage.getItem(CHAVE_TEMA);
      if (!alteradoPeloUsuario) {
        set({ modo: validarModo(salvo), hidratado: true });
      } else {
        set({ hidratado: true });
      }
    } catch {
      set({ hidratado: true });
    }
  },
  definirModo: (modo) => {
    alteradoPeloUsuario = true;
    set({ modo, hidratado: true });
    void salvarTema(modo);
  },
}));
