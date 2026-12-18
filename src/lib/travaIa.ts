import { Platform } from 'react-native';

const CHAVE_TRAVA_STORAGE = 'lifeos_trava_ia_v1';

export const COOLDOWN_CHAMADA_MS = 2500;
export const MAX_CHAMADAS_POR_MIN = 6;
export const MAX_CHAMADAS_POR_HORA = 40;
export const CIRCUITO_ERRO_MS = 60_000;
export const CIRCUITO_COTA_MS = 180_000;
export const CACHE_RESPOSTA_TTL_MS = 30_000;

export type MotivoBloqueioIa =
  | 'cooldown'
  | 'limite_minuto'
  | 'limite_hora'
  | 'circuito_aberto';

export type EstadoTravaPersitido = {
  chamadasMs: number[];
  falhasSeguidas: number;
  circuitoAte: number;
  motivoCircuito?: 'cota' | 'erro';
};

type EntradaCache = {
  criadoEm: number;
  valor: unknown;
};

let estadoMemoria: EstadoTravaPersitido = {
  chamadasMs: [],
  falhasSeguidas: 0,
  circuitoAte: 0,
};

const cacheRespostas = new Map<string, EntradaCache>();

function carregarEstado(): EstadoTravaPersitido {
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const bruto = localStorage.getItem(CHAVE_TRAVA_STORAGE);
      if (bruto) {
        const parsed = JSON.parse(bruto) as Partial<EstadoTravaPersitido>;
        estadoMemoria = {
          chamadasMs: Array.isArray(parsed.chamadasMs)
            ? parsed.chamadasMs.filter((n) => typeof n === 'number')
            : [],
          falhasSeguidas: Number(parsed.falhasSeguidas) || 0,
          circuitoAte: Number(parsed.circuitoAte) || 0,
          motivoCircuito:
            parsed.motivoCircuito === 'cota' || parsed.motivoCircuito === 'erro'
              ? parsed.motivoCircuito
              : undefined,
        };
      }
    }
  } catch {
    // mantém estado em memória
  }
  return estadoMemoria;
}

function salvarEstado(prox: EstadoTravaPersitido): void {
  estadoMemoria = prox;
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(CHAVE_TRAVA_STORAGE, JSON.stringify(prox));
    }
  } catch {
    // ignora falha de storage
  }
}

export function ehErroCotaOuRateLimit(erro: unknown): boolean {
  if (!erro) return false;
  const msg =
    erro instanceof Error
      ? erro.message
      : typeof erro === 'object' && erro !== null && 'message' in erro
        ? String((erro as { message?: unknown }).message ?? '')
        : String(erro);
  return /429|resource_exhausted|quota|rate[_ -]?limit|too many requests|limit exceeded/i.test(msg);
}

export function podeChamarGemini(agoraMs = Date.now()): {
  permitido: boolean;
  motivo?: MotivoBloqueioIa;
  esperarSeg?: number;
  restanteMinuto: number;
  restanteHora: number;
} {
  const estado = carregarEstado();
  const umaHoraAtras = agoraMs - 60 * 60 * 1000;
  const chamadasHora = estado.chamadasMs.filter((ts) => ts >= umaHoraAtras);

  if (chamadasHora.length !== estado.chamadasMs.length) {
    salvarEstado({ ...estado, chamadasMs: chamadasHora });
  }

  const umMinutoAtras = agoraMs - 60 * 1000;
  const chamadasMinuto = chamadasHora.filter((ts) => ts >= umMinutoAtras);
  const restanteMinuto = Math.max(0, MAX_CHAMADAS_POR_MIN - chamadasMinuto.length);
  const restanteHora = Math.max(0, MAX_CHAMADAS_POR_HORA - chamadasHora.length);

  if (estado.circuitoAte > agoraMs) {
    return {
      permitido: false,
      motivo: 'circuito_aberto',
      esperarSeg: Math.max(1, Math.ceil((estado.circuitoAte - agoraMs) / 1000)),
      restanteMinuto,
      restanteHora,
    };
  }

  const ultima = chamadasHora[chamadasHora.length - 1];
  if (ultima && agoraMs - ultima < COOLDOWN_CHAMADA_MS) {
    return {
      permitido: false,
      motivo: 'cooldown',
      esperarSeg: Math.max(1, Math.ceil((COOLDOWN_CHAMADA_MS - (agoraMs - ultima)) / 1000)),
      restanteMinuto,
      restanteHora,
    };
  }

  if (chamadasMinuto.length >= MAX_CHAMADAS_POR_MIN) {
    const maisAntigaMin = chamadasMinuto[0];
    return {
      permitido: false,
      motivo: 'limite_minuto',
      esperarSeg: Math.max(1, Math.ceil((60_000 - (agoraMs - maisAntigaMin)) / 1000)),
      restanteMinuto: 0,
      restanteHora,
    };
  }

  if (chamadasHora.length >= MAX_CHAMADAS_POR_HORA) {
    const maisAntigaHora = chamadasHora[0];
    return {
      permitido: false,
      motivo: 'limite_hora',
      esperarSeg: Math.max(1, Math.ceil((3_600_000 - (agoraMs - maisAntigaHora)) / 1000)),
      restanteMinuto,
      restanteHora: 0,
    };
  }

  return {
    permitido: true,
    restanteMinuto,
    restanteHora,
  };
}

export function registrarTentativaGemini(agoraMs = Date.now()): void {
  const estado = carregarEstado();
  const umaHoraAtras = agoraMs - 60 * 60 * 1000;
  const chamadasHora = estado.chamadasMs.filter((ts) => ts >= umaHoraAtras);
  chamadasHora.push(agoraMs);
  salvarEstado({ ...estado, chamadasMs: chamadasHora });
}

export function registrarSucessoGemini(): void {
  const estado = carregarEstado();
  salvarEstado({
    ...estado,
    falhasSeguidas: 0,
    circuitoAte: 0,
    motivoCircuito: undefined,
  });
}

export function registrarFalhaGemini(
  erro: unknown,
  agoraMs = Date.now()
): { circuitoAberto: boolean; cotaEsgotada: boolean; pausaSeg: number } {
  const estado = carregarEstado();
  const cota = ehErroCotaOuRateLimit(erro);
  const falhas = estado.falhasSeguidas + 1;

  if (cota) {
    salvarEstado({
      ...estado,
      falhasSeguidas: falhas,
      circuitoAte: agoraMs + CIRCUITO_COTA_MS,
      motivoCircuito: 'cota',
    });
    return {
      circuitoAberto: true,
      cotaEsgotada: true,
      pausaSeg: Math.round(CIRCUITO_COTA_MS / 1000),
    };
  }

  if (falhas >= 2) {
    salvarEstado({
      ...estado,
      falhasSeguidas: falhas,
      circuitoAte: agoraMs + CIRCUITO_ERRO_MS,
      motivoCircuito: 'erro',
    });
    return {
      circuitoAberto: true,
      cotaEsgotada: false,
      pausaSeg: Math.round(CIRCUITO_ERRO_MS / 1000),
    };
  }

  salvarEstado({ ...estado, falhasSeguidas: falhas });
  return { circuitoAberto: false, cotaEsgotada: false, pausaSeg: 0 };
}

export function lerCacheRespostaIa<T>(chave: string, agoraMs = Date.now()): T | null {
  const item = cacheRespostas.get(chave);
  if (!item) return null;
  if (agoraMs - item.criadoEm > CACHE_RESPOSTA_TTL_MS) {
    cacheRespostas.delete(chave);
    return null;
  }
  return item.valor as T;
}

export function salvarCacheRespostaIa<T>(chave: string, valor: T, agoraMs = Date.now()): void {
  if (cacheRespostas.size >= 30) {
    const primeira = cacheRespostas.keys().next().value;
    if (primeira) cacheRespostas.delete(primeira);
  }
  cacheRespostas.set(chave, { criadoEm: agoraMs, valor });
}

export function resetarTravaIa(): void {
  cacheRespostas.clear();
  salvarEstado({
    chamadasMs: [],
    falhasSeguidas: 0,
    circuitoAte: 0,
    motivoCircuito: undefined,
  });
}
