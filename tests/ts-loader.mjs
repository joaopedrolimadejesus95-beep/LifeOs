import { existsSync } from 'node:fs';
import { dirname, resolve as pathResolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = pathResolve(__dirname, '..');

const MOCK_SUPABASE = `
export const supabaseConfigurado = false;
export const supabase = {
  auth: {
    getSession: async () => ({ data: { session: null } }),
  },
  functions: {
    invoke: async () => ({ data: null, error: null }),
  },
};
`;

const MOCK_ROTINA = `
const estado = {
  janelas: [],
  treinos: [],
  materias: [],
  preferencias: [],
  diaAtual: null,
  chamadas: [],
  aplicarHorarioPadraoSemana(inicio, fim, deslocamento_min, dias_pesados) {
    estado.chamadas.push({ metodo: 'aplicarHorarioPadraoSemana', args: [inicio, fim, deslocamento_min, dias_pesados] });
  },
  adicionarTreino(treino) {
    estado.chamadas.push({ metodo: 'adicionarTreino', args: [treino] });
  },
  adicionarMateria(materia) {
    estado.chamadas.push({ metodo: 'adicionarMateria', args: [materia] });
  },
  adicionarEntrega(entrega) {
    estado.chamadas.push({ metodo: 'adicionarEntrega', args: [entrega] });
  },
  registrarFimExpediente(energia, fim_real) {
    estado.chamadas.push({ metodo: 'registrarFimExpediente', args: [energia, fim_real] });
  },
  recalcularDiaHoje(opts) {
    estado.chamadas.push({ metodo: 'recalcularDiaHoje', args: [opts] });
  },
  ativarDescansoPlanejado() {
    estado.chamadas.push({ metodo: 'ativarDescansoPlanejado', args: [] });
  },
  adicionarPreferencia(texto) {
    estado.chamadas.push({ metodo: 'adicionarPreferencia', args: [texto] });
  },
};

export const useRotina = {
  getState: () => estado,
};
`;

const MOCK_RN = `
export const Platform = { OS: 'android' };
export const Linking = {
  _canOpen: true,
  _opened: [],
  canOpenURL: async () => Linking._canOpen,
  openURL: async (url) => { Linking._opened.push(url); },
};
`;

const MOCK_ASYNC_STORAGE = `
const store = new Map();
export default {
  getItem: async (k) => store.get(k) ?? null,
  setItem: async (k, v) => { store.set(k, v); },
  removeItem: async (k) => { store.delete(k); },
};
`;

const MOCK_CRYPTO = `
import { createHash, randomBytes } from 'node:crypto';
export const CryptoDigestAlgorithm = { SHA256: 'sha256' };
export function getRandomBytes(n) {
  return new Uint8Array(randomBytes(n));
}
export async function digestStringAsync(_alg, valor) {
  return createHash('sha256').update(valor).digest('hex');
}
`;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@react-native-async-storage/async-storage') {
    return { url: 'ritmo-mock:///async-storage', shortCircuit: true };
  }
  if (specifier === 'expo-crypto') {
    return { url: 'ritmo-mock:///expo-crypto', shortCircuit: true };
  }
  if (specifier === 'react-native') {
    return { url: 'ritmo-mock:///react-native', shortCircuit: true };
  }
  if (specifier === '@/lib/supabase') {
    return { url: 'ritmo-mock:///supabase', shortCircuit: true };
  }
  if (specifier === '@/stores/rotina') {
    return { url: 'ritmo-mock:///rotina', shortCircuit: true };
  }

  if (specifier.startsWith('@/')) {
    const rel = specifier.slice(2);
    const base = pathResolve(rootDir, 'src', rel);
    const candidates = [base, `${base}.ts`, `${base}.tsx`];
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }
  }

  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url === 'ritmo-mock:///async-storage') {
    return { format: 'module', shortCircuit: true, source: MOCK_ASYNC_STORAGE };
  }
  if (url === 'ritmo-mock:///expo-crypto') {
    return { format: 'module', shortCircuit: true, source: MOCK_CRYPTO };
  }
  if (url === 'ritmo-mock:///react-native') {
    return { format: 'module', shortCircuit: true, source: MOCK_RN };
  }
  if (url === 'ritmo-mock:///supabase') {
    return { format: 'module', shortCircuit: true, source: MOCK_SUPABASE };
  }
  if (url === 'ritmo-mock:///rotina') {
    return { format: 'module', shortCircuit: true, source: MOCK_ROTINA };
  }
  return nextLoad(url, context);
}
