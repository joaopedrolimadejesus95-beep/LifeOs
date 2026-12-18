import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';

import {
  calcularJanelaLivre,
  dataLocalISO,
  definirModoDia,
  gerarBlocosDoDia,
  horaDeMinutos,
  minutosDeHora,
} from '@/lib/motor';
import { gerarEventosParaBloco, type EventoXpLocal } from '@/lib/evolucao';
import type { EventoIcal } from '@/lib/ical';
import { SPOTIFY_PADRAO, type ConfigSpotify, type PlaylistGerada } from '@/lib/spotify';
import {
  agendarSincronizacaoNuvem,
  cancelarSincronizacaoNuvem,
  carregarRotinaNuvem,
} from '@/lib/syncSupabase';
import type {
  Bloco,
  Dia,
  Entrega,
  JanelaTrabalho,
  Materia,
  NivelEnergia,
  Treino,
} from '@/types/dominio';

const CHAVE_LEGADA = 'ritmo_estado_v1';

function chaveUsuario(usuarioId: string): string {
  return `lifeos_rotina_v2_${usuarioId || 'convidado'}`;
}

export type ConfigIntegracoes = {
  moodleIcalUrl: string;
  classroomIcalUrl?: string;
  spotify: ConfigSpotify;
  emailResumo: {
    ativo: boolean;
    horario: string;
    destino: string;
    semanalDomingo: boolean;
  };
};

type DadosPersistidos = {
  janelas: JanelaTrabalho[];
  treinos: Treino[];
  materias: Materia[];
  entregas: Entrega[];
  diaAtual: Dia | null;
  expedienteEncerradoData: string | null;
  eventosXp: EventoXpLocal[];
  entregasPontuadas: string[];
  preferencias: string[];
  integracoes: ConfigIntegracoes;
  playlistsGeradas?: PlaylistGerada[];
  onboardingConcluido?: boolean;
};

type EstadoRotina = DadosPersistidos & {
  usuarioIdAtivo: string;
  hidratado: boolean;
  nuvemVerificada: boolean;
  carregar: (usuarioId?: string) => Promise<void>;
  salvarJanela: (janela: Omit<JanelaTrabalho, 'id'>) => void;
  aplicarHorarioPadraoSemana: (inicio: string, fim: string, deslocamentoMin: number, diasPesados: number[]) => void;
  adicionarTreino: (treino: Omit<Treino, 'id'>) => void;
  atualizarTreino: (id: string, patch: Partial<Omit<Treino, 'id'>>) => void;
  removerTreino: (id: string) => void;
  adicionarMateria: (materia: Omit<Materia, 'id'>) => void;
  atualizarMateria: (id: string, patch: Partial<Omit<Materia, 'id'>>) => void;
  removerMateria: (id: string) => void;
  adicionarEntrega: (entrega: Omit<Entrega, 'id'>) => void;
  alternarEntregaConcluida: (id: string) => void;
  removerEntrega: (id: string) => void;
  recalcularDiaHoje: (opcoes?: { energia?: NivelEnergia | null; fimReal?: string | null }) => void;
  registrarFimExpediente: (energia: NivelEnergia, fimReal?: string) => void;
  ativarDiaCaotico: () => void;
  ativarDescansoPlanejado: () => void;
  concluirBloco: (id: string) => void;
  desfazerBloco: (id: string) => void;
  reduzirBloco: (id: string) => void;
  microPassoBloco: (id: string) => void;
  moverBloco: (id: string) => void;
  salvarNotaBloco: (id: string, nota: string) => void;
  carregarExemplo: () => void;
  adicionarPreferencia: (texto: string) => void;
  atualizarIntegracoes: (patch: Partial<ConfigIntegracoes>) => void;
  registrarPlaylistGerada: (playlist: PlaylistGerada, treinoId?: string) => void;
  marcarOnboardingConcluido: () => void;
  importarEntregasIcal: (eventos: EventoIcal[]) => number;
  limparTudo: (sincronizarNuvem?: boolean) => void;
  resetarSessao: () => void;
};

function idUnico(prefixo: string): string {
  return `${prefixo}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

let carregamentoSeq = 0;

function chaveIdentidadeBloco(b: Bloco): string {
  if (b.entrega_id) return `entrega:${b.entrega_id}`;
  if (b.treino_id) return `treino:${b.treino_id}`;
  if (b.materia_id) return `materia:${b.materia_id}`;
  const limpo = b.titulo
    .replace(/^(Micro-passo:|Revisão rápida:|Micro-leitura:|Preparar:)\s*/i, '')
    .replace(/\s*\((?:express|alongamento \/ micro)\)\s*$/i, '')
    .trim()
    .toLowerCase();
  return `titulo:${b.tipo}:${limpo}`;
}

async function persistir(usuarioId: string, dados: DadosPersistidos) {
  try {
    const json = JSON.stringify(dados);
    const chave = chaveUsuario(usuarioId);
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(chave, json);
      return;
    }
    await AsyncStorage.setItem(chave, json);
  } catch {
    // ignora falha de persistência local
  }
}

async function lerPersistido(usuarioId: string): Promise<DadosPersistidos | null> {
  const chave = chaveUsuario(usuarioId);
  try {
    let bruto =
      Platform.OS === 'web'
        ? localStorage.getItem(chave)
        : await AsyncStorage.getItem(chave);
    if (!bruto && usuarioId === 'convidado') {
      bruto =
        Platform.OS === 'web'
          ? localStorage.getItem(CHAVE_LEGADA)
          : await AsyncStorage.getItem(CHAVE_LEGADA);
    }
    return bruto ? (JSON.parse(bruto) as DadosPersistidos) : null;
  } catch {
    return null;
  }
}

const INTEGRACOES_PADRAO: ConfigIntegracoes = {
  moodleIcalUrl: '',
  classroomIcalUrl: '',
  spotify: SPOTIFY_PADRAO,
  emailResumo: {
    ativo: true,
    horario: '07:30',
    destino: '',
    semanalDomingo: true,
  },
};

function extrairDados(s: EstadoRotina): DadosPersistidos {
  return {
    janelas: s.janelas,
    treinos: s.treinos,
    materias: s.materias,
    entregas: s.entregas,
    diaAtual: s.diaAtual,
    expedienteEncerradoData: s.expedienteEncerradoData,
    eventosXp: s.eventosXp ?? [],
    entregasPontuadas: s.entregasPontuadas ?? [],
    preferencias: s.preferencias ?? [],
    integracoes: s.integracoes ?? INTEGRACOES_PADRAO,
    playlistsGeradas: s.playlistsGeradas ?? [],
    onboardingConcluido: s.onboardingConcluido ?? false,
  };
}

function construirDiaHoje(
  estado: DadosPersistidos,
  energiaOverride?: NivelEnergia | null,
  fimRealOverride?: string | null
): Dia {
  const agora = new Date();
  const hoje = dataLocalISO(agora);
  const diaSemana = agora.getDay();
  const janela = estado.janelas.find((j) => j.dia_semana === diaSemana);
  const existente = estado.diaAtual?.data === hoje ? estado.diaAtual : null;

  const energia = energiaOverride !== undefined ? energiaOverride : (existente?.energia ?? null);
  const fimReal =
    fimRealOverride !== undefined ? fimRealOverride : (existente?.expediente_fim_real ?? null);

  if (existente?.descanso_planejado) {
    return {
      ...existente,
      energia,
      expediente_fim_real: fimReal,
    };
  }

  const { janelaLivreMin } = calcularJanelaLivre({ janela, fimReal });
  const modo = definirModoDia(energia, janelaLivreMin, janela?.dia_pesado ?? false);

  const preservados =
    existente?.blocos.filter(
      (b) => b.status === 'concluido' || b.status === 'movido' || Boolean(b.nota?.trim())
    ) ?? [];
  const gerados = gerarBlocosDoDia({
    data: hoje,
    diaSemana,
    modo,
    janela,
    fimReal,
    treinos: estado.treinos,
    materias: estado.materias,
    entregas: estado.entregas,
  });

  // Mantém blocos já concluídos/adiados/com nota hoje e completa com novos pendentes até o limite de 3
  const chavesPreservadas = new Set(preservados.map(chaveIdentidadeBloco));
  const pendentes = gerados.filter((b) => !chavesPreservadas.has(chaveIdentidadeBloco(b)));
  const blocos = [...preservados, ...pendentes].slice(0, 3);

  return {
    id: existente?.id ?? idUnico('dia'),
    data: hoje,
    modo,
    energia,
    descanso_planejado: false,
    expediente_fim_real: fimReal,
    blocos,
  };
}

const ESTADO_VAZIO: DadosPersistidos = {
  janelas: [],
  treinos: [],
  materias: [],
  entregas: [],
  diaAtual: null,
  expedienteEncerradoData: null,
  eventosXp: [],
  entregasPontuadas: [],
  preferencias: [],
  integracoes: INTEGRACOES_PADRAO,
  playlistsGeradas: [],
  onboardingConcluido: false,
};

export const useRotina = create<EstadoRotina>((set, get) => {
  const atualizar = (
    mutador: (atual: EstadoRotina) => Partial<DadosPersistidos>,
    opcoes?: { sincronizar?: boolean }
  ) => {
    set((atual) => {
      const patch = mutador(atual);
      if (Object.keys(patch).length === 0) return {};
      const proximo = { ...extrairDados(atual), ...patch };
      void persistir(atual.usuarioIdAtivo, proximo);
      const deveSincronizar =
        (opcoes?.sincronizar ?? true) &&
        atual.usuarioIdAtivo !== 'convidado' &&
        (patch.janelas !== undefined ||
          patch.treinos !== undefined ||
          patch.materias !== undefined ||
          patch.entregas !== undefined ||
          patch.integracoes !== undefined ||
          patch.preferencias !== undefined ||
          patch.diaAtual !== undefined ||
          patch.eventosXp !== undefined ||
          patch.playlistsGeradas !== undefined);
      if (deveSincronizar) {
        agendarSincronizacaoNuvem({
          usuarioId: atual.usuarioIdAtivo,
          janelas: proximo.janelas,
          treinos: proximo.treinos,
          materias: proximo.materias,
          entregas: proximo.entregas,
          preferencias: proximo.preferencias,
          eventosXp: proximo.eventosXp,
          diaAtual: proximo.diaAtual,
          moodleIcalUrl: proximo.integracoes.moodleIcalUrl,
          classroomIcalUrl: proximo.integracoes.classroomIcalUrl ?? '',
          spotify: proximo.integracoes.spotify,
          playlistsGeradas: proximo.playlistsGeradas ?? [],
          emailResumo: proximo.integracoes.emailResumo,
        });
      }
      return patch;
    });
  };

  return {
    ...ESTADO_VAZIO,
    usuarioIdAtivo: 'convidado',
    hidratado: false,
    nuvemVerificada: false,

    carregar: async (usuarioId = 'convidado') => {
      const seq = ++carregamentoSeq;
      set({ usuarioIdAtivo: usuarioId, hidratado: false, nuvemVerificada: false });
      const salvo = await lerPersistido(usuarioId);
      if (seq !== carregamentoSeq || get().usuarioIdAtivo !== usuarioId) return;

      const base: DadosPersistidos = {
        ...ESTADO_VAZIO,
        ...salvo,
        integracoes: {
          ...INTEGRACOES_PADRAO,
          ...salvo?.integracoes,
          spotify: { ...SPOTIFY_PADRAO, ...salvo?.integracoes?.spotify },
          emailResumo: {
            ...INTEGRACOES_PADRAO.emailResumo,
            ...salvo?.integracoes?.emailResumo,
          },
        },
      };
      const temBaseLocal =
        base.janelas.length > 0 || base.treinos.length > 0 || base.materias.length > 0;
      const hoje = dataLocalISO();
      const precisaGerar = !base.diaAtual || base.diaAtual.data !== hoje;
      const diaAtual = precisaGerar ? construirDiaHoje(base) : base.diaAtual;
      set({
        ...base,
        onboardingConcluido: Boolean(base.onboardingConcluido || temBaseLocal),
        usuarioIdAtivo: usuarioId,
        diaAtual,
        hidratado: true,
      });

      if (usuarioId === 'convidado') {
        set({ nuvemVerificada: true });
        return;
      }

      // Tenta mesclar dados da nuvem em segundo plano se logado no Supabase (com timeout offline)
      const nuvem = await Promise.race([
        carregarRotinaNuvem().catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
      ]);
      if (seq !== carregamentoSeq || get().usuarioIdAtivo !== usuarioId) return;

      if (nuvem) {
        set((atual) => {
          if (atual.usuarioIdAtivo !== usuarioId) return {};
          const eventosMescladosMap = new Map<string, EventoXpLocal>();
          for (const ev of atual.eventosXp ?? []) eventosMescladosMap.set(ev.id, ev);
          for (const ev of nuvem.eventosXp ?? []) eventosMescladosMap.set(ev.id, ev);

          const playlistsMap = new Map<string, PlaylistGerada>();
          for (const pl of nuvem.playlistsGeradas ?? []) playlistsMap.set(pl.id, pl);
          for (const pl of atual.playlistsGeradas ?? []) playlistsMap.set(pl.id, pl);

          const concluirLocal = (atual.diaAtual?.blocos ?? []).filter(
            (b) => b.status === 'concluido'
          ).length;
          const concluirNuvem = (nuvem.diaAtual?.blocos ?? []).filter(
            (b) => b.status === 'concluido'
          ).length;
          const temAjusteLocalHoje =
            atual.diaAtual?.data === hoje &&
            (Boolean(atual.diaAtual.descanso_planejado) ||
              atual.diaAtual.modo === 'sobrevivencia' ||
              atual.diaAtual.blocos.some(
                (b) => b.status !== 'pendente' || b.versao !== 'completa' || Boolean(b.nota)
              ));

          const mesclado: DadosPersistidos = {
            ...extrairDados(atual),
            janelas: nuvem.janelas,
            treinos: nuvem.treinos,
            materias: nuvem.materias,
            entregas: nuvem.entregas,
            preferencias: Array.from(
              new Set([...(nuvem.preferencias ?? []), ...(atual.preferencias ?? [])])
            ),
            eventosXp: Array.from(eventosMescladosMap.values()),
            playlistsGeradas: Array.from(playlistsMap.values()).slice(0, 20),
            integracoes: {
              ...atual.integracoes,
              moodleIcalUrl: nuvem.moodleIcalUrl ?? atual.integracoes.moodleIcalUrl,
              classroomIcalUrl:
                nuvem.classroomIcalUrl ?? atual.integracoes.classroomIcalUrl ?? '',
              spotify: nuvem.spotify
                ? { ...atual.integracoes.spotify, ...nuvem.spotify }
                : atual.integracoes.spotify,
              emailResumo: nuvem.emailResumo
                ? { ...atual.integracoes.emailResumo, ...nuvem.emailResumo }
                : atual.integracoes.emailResumo,
            },
          };

          const diaFinal =
            nuvem.diaAtual &&
            nuvem.diaAtual.data === hoje &&
            (concluirNuvem > concluirLocal ||
              (concluirNuvem === concluirLocal && !temAjusteLocalHoje))
              ? nuvem.diaAtual
              : atual.diaAtual?.data === hoje && temAjusteLocalHoje
                ? atual.diaAtual
                : construirDiaHoje(mesclado);

          const temBaseNuvem =
            mesclado.janelas.length > 0 ||
            mesclado.treinos.length > 0 ||
            mesclado.materias.length > 0;
          const estadoFinal = {
            ...mesclado,
            onboardingConcluido: Boolean(atual.onboardingConcluido || temBaseNuvem),
            diaAtual: diaFinal,
            nuvemVerificada: true,
          };
          void persistir(usuarioId, extrairDados({ ...atual, ...estadoFinal }));
          return estadoFinal;
        });
      } else {
        set({ nuvemVerificada: true });
      }
    },

    salvarJanela: (janela) =>
      atualizar((s) => {
        const filtradas = s.janelas.filter((j) => j.dia_semana !== janela.dia_semana);
        const janelas = [...filtradas, { ...janela, id: idUnico('jan') }];
        const next = { ...extrairDados(s), janelas };
        return { janelas, diaAtual: construirDiaHoje(next) };
      }),

    aplicarHorarioPadraoSemana: (inicio, fim, deslocamentoMin, diasPesados) =>
      atualizar((s) => {
        const janelas: JanelaTrabalho[] = [1, 2, 3, 4, 5].map((diaSemana) => ({
          id: idUnico('jan'),
          dia_semana: diaSemana,
          inicio,
          fim,
          deslocamento_min: deslocamentoMin,
          dia_pesado: diasPesados.includes(diaSemana),
        }));
        const next = { ...extrairDados(s), janelas };
        return { janelas, diaAtual: construirDiaHoje(next) };
      }),

    adicionarTreino: (treino) =>
      atualizar((s) => {
        const treinos = [...s.treinos, { ...treino, id: idUnico('trn') }];
        const next = { ...extrairDados(s), treinos };
        return { treinos, diaAtual: construirDiaHoje(next) };
      }),

    atualizarTreino: (id, patch) =>
      atualizar((s) => {
        const treinos = s.treinos.map((t) => (t.id === id ? { ...t, ...patch } : t));
        const next = { ...extrairDados(s), treinos };
        return { treinos, diaAtual: construirDiaHoje(next) };
      }),

    removerTreino: (id) =>
      atualizar((s) => {
        const treinos = s.treinos.filter((t) => t.id !== id);
        const next = { ...extrairDados(s), treinos };
        return { treinos, diaAtual: construirDiaHoje(next) };
      }),

    adicionarMateria: (materia) =>
      atualizar((s) => {
        const materias = [...s.materias, { ...materia, id: idUnico('mat') }];
        const next = { ...extrairDados(s), materias };
        return { materias, diaAtual: construirDiaHoje(next) };
      }),

    atualizarMateria: (id, patch) =>
      atualizar((s) => {
        const materias = s.materias.map((m) => (m.id === id ? { ...m, ...patch } : m));
        const next = { ...extrairDados(s), materias };
        return { materias, diaAtual: construirDiaHoje(next) };
      }),

    removerMateria: (id) =>
      atualizar((s) => {
        const materias = s.materias.filter((m) => m.id !== id);
        const next = { ...extrairDados(s), materias };
        return { materias, diaAtual: construirDiaHoje(next) };
      }),

    adicionarEntrega: (entrega) =>
      atualizar((s) => {
        const entregas = [...s.entregas, { ...entrega, id: idUnico('ent') }];
        const next = { ...extrairDados(s), entregas };
        return { entregas, diaAtual: construirDiaHoje(next) };
      }),

    alternarEntregaConcluida: (id) =>
      atualizar((s) => {
        const alvo = s.entregas.find((e) => e.id === id);
        const concluiuAgora = alvo && !alvo.concluida;
        const jaPontuou = (s.entregasPontuadas ?? []).includes(id);
        const entregas = s.entregas.map((e) =>
          e.id === id ? { ...e, concluida: !e.concluida } : e
        );
        const next = { ...extrairDados(s), entregas };
        const novoEvento: EventoXpLocal[] =
          concluiuAgora && !jaPontuou
            ? [
                {
                  id: idUnico('xp'),
                  data: dataLocalISO(),
                  barra: 'foco',
                  pontos: 15,
                  motivo: `Entrega: ${alvo.titulo}`,
                  duracaoMin: 0,
                  categoria: 'entrega',
                  criadoEm: new Date().toISOString(),
                },
              ]
            : [];
        return {
          entregas,
          diaAtual: construirDiaHoje(next),
          eventosXp: [...(s.eventosXp ?? []), ...novoEvento],
          entregasPontuadas:
            concluiuAgora && !jaPontuou
              ? [...(s.entregasPontuadas ?? []), id]
              : (s.entregasPontuadas ?? []),
        };
      }),

    removerEntrega: (id) =>
      atualizar((s) => {
        const entregas = s.entregas.filter((e) => e.id !== id);
        const next = { ...extrairDados(s), entregas };
        return { entregas, diaAtual: construirDiaHoje(next) };
      }),

    recalcularDiaHoje: (opcoes) =>
      atualizar((s) => ({
        diaAtual: construirDiaHoje(extrairDados(s), opcoes?.energia, opcoes?.fimReal),
      })),

    registrarFimExpediente: (energia, fimReal) =>
      atualizar((s) => {
        const agora = new Date();
        const horaAtual = horaDeMinutos(agora.getHours() * 60 + agora.getMinutes());
        const fim = fimReal ?? horaAtual;
        return {
          expedienteEncerradoData: dataLocalISO(agora),
          diaAtual: construirDiaHoje(extrairDados(s), energia, fim),
        };
      }),

    ativarDiaCaotico: () =>
      atualizar((s) => {
        const base = construirDiaHoje(extrairDados(s), 'baixa');
        const primeiro = base.blocos[0];
        const blocos = primeiro
          ? [
              {
                ...primeiro,
                versao: 'micro' as const,
                duracao_min: Math.min(10, primeiro.duracao_min),
                titulo: `Micro-passo: ${primeiro.titulo.replace(/^Micro-passo:\s*/i, '')}`,
              },
            ]
          : [];
        return {
          diaAtual: {
            ...base,
            modo: 'sobrevivencia',
            energia: 'baixa',
            blocos,
          },
        };
      }),

    ativarDescansoPlanejado: () =>
      atualizar((s) => {
        const hoje = dataLocalISO();
        const atual = s.diaAtual?.data === hoje ? s.diaAtual : construirDiaHoje(extrairDados(s));
        if (atual.descanso_planejado) return {};
        const descanso: Bloco = {
          id: idUnico('desc'),
          tipo: 'descanso',
          versao: 'completa',
          titulo: 'Descanso planejado (conta como vitória)',
          inicio: null,
          duracao_min: 0,
          status: 'concluido',
          nota: null,
        };
        const novosEventos: EventoXpLocal[] = gerarEventosParaBloco(descanso, hoje).map((ev) => ({
          ...ev,
          id: idUnico('xp'),
          criadoEm: new Date().toISOString(),
        }));
        return {
          diaAtual: {
            ...atual,
            descanso_planejado: true,
            blocos: [descanso],
          },
          eventosXp: [...(s.eventosXp ?? []), ...novosEventos],
        };
      }),

    concluirBloco: (id) =>
      atualizar((s) => {
        const hoje = dataLocalISO();
        if (!s.diaAtual || s.diaAtual.data !== hoje) {
          return { diaAtual: construirDiaHoje(extrairDados(s)) };
        }
        const alvo = s.diaAtual.blocos.find((b) => b.id === id);
        if (!alvo || alvo.status === 'concluido') return {};
        const blocos = s.diaAtual.blocos.map((b) =>
          b.id === id ? { ...b, status: 'concluido' as const } : b
        );
        const jaPontuouHoje = (s.eventosXp ?? []).some(
          (ev) => ev.blocoId === id && ev.data === hoje
        );
        const novosEventos: EventoXpLocal[] = jaPontuouHoje
          ? []
          : gerarEventosParaBloco(alvo, hoje).map((ev) => ({
              ...ev,
              id: idUnico('xp'),
              blocoId: alvo.id,
              criadoEm: new Date().toISOString(),
            }));
        const materias = alvo.materia_id
          ? s.materias.map((m) => (m.id === alvo.materia_id ? { ...m, ultimo_estudo: hoje } : m))
          : s.materias;
        const entregas =
          alvo.entrega_id && !alvo.titulo.startsWith('Preparar:')
            ? s.entregas.map((e) =>
                e.id === alvo.entrega_id ? { ...e, concluida: true } : e
              )
            : s.entregas;

        return {
          diaAtual: { ...s.diaAtual, blocos },
          materias,
          entregas,
          eventosXp: [...(s.eventosXp ?? []), ...novosEventos],
        };
      }),

    desfazerBloco: (id) =>
      atualizar((s) => {
        const hoje = dataLocalISO();
        if (!s.diaAtual || s.diaAtual.data !== hoje) return {};
        const alvo = s.diaAtual.blocos.find((b) => b.id === id);
        if (!alvo || alvo.status !== 'concluido') return {};
        const blocos = s.diaAtual.blocos.map((b) =>
          b.id === id ? { ...b, status: 'pendente' as const } : b
        );
        const eventosXp = (s.eventosXp ?? []).filter(
          (ev) => !(ev.blocoId === id && ev.data === hoje)
        );
        const entregas =
          alvo.entrega_id && !alvo.titulo.startsWith('Preparar:')
            ? s.entregas.map((e) =>
                e.id === alvo.entrega_id ? { ...e, concluida: false } : e
              )
            : s.entregas;
        return { diaAtual: { ...s.diaAtual, blocos }, eventosXp, entregas };
      }),

    reduzirBloco: (id) =>
      atualizar((s) => {
        const hoje = dataLocalISO();
        if (!s.diaAtual || s.diaAtual.data !== hoje) {
          return { diaAtual: construirDiaHoje(extrairDados(s)) };
        }
        const blocos = s.diaAtual.blocos.map((b) => {
          if (b.id !== id) return b;
          const novaDuracao = Math.max(10, Math.min(25, Math.round(b.duracao_min / 2)));
          return {
            ...b,
            versao: 'express' as const,
            duracao_min: novaDuracao,
            titulo: b.titulo.includes('(express)') ? b.titulo : `${b.titulo} (express)`,
          };
        });
        return { diaAtual: { ...s.diaAtual, blocos } };
      }),

    microPassoBloco: (id) =>
      atualizar((s) => {
        const hoje = dataLocalISO();
        if (!s.diaAtual || s.diaAtual.data !== hoje) {
          return { diaAtual: construirDiaHoje(extrairDados(s)) };
        }
        const blocos = s.diaAtual.blocos.map((b) => {
          if (b.id !== id) return b;
          return {
            ...b,
            versao: 'micro' as const,
            duracao_min: 5,
            titulo: `Micro-passo: ${b.titulo.replace(/^Micro-passo:\s*/i, '')}`,
          };
        });
        return { diaAtual: { ...s.diaAtual, blocos } };
      }),

    moverBloco: (id) =>
      atualizar((s) => {
        const hoje = dataLocalISO();
        if (!s.diaAtual || s.diaAtual.data !== hoje) {
          return { diaAtual: construirDiaHoje(extrairDados(s)) };
        }
        const blocos = s.diaAtual.blocos.map((b) =>
          b.id === id ? { ...b, status: 'movido' as const } : b
        );
        return { diaAtual: { ...s.diaAtual, blocos } };
      }),

    salvarNotaBloco: (id, nota) =>
      atualizar((s) => {
        const hoje = dataLocalISO();
        if (!s.diaAtual || s.diaAtual.data !== hoje) {
          return { diaAtual: construirDiaHoje(extrairDados(s)) };
        }
        const blocos = s.diaAtual.blocos.map((b) => (b.id === id ? { ...b, nota } : b));
        return { diaAtual: { ...s.diaAtual, blocos } };
      }),

    carregarExemplo: () =>
      atualizar(() => {
        const agora = new Date();
        const amanha = new Date(agora.getTime() + 24 * 60 * 60 * 1000).toISOString();
        const base: DadosPersistidos = {
          janelas: [1, 2, 3, 4, 5].map((d) => ({
            id: idUnico('jan'),
            dia_semana: d,
            inicio: '09:00',
            fim: '18:00',
            deslocamento_min: 30,
            dia_pesado: d === 2 || d === 4,
          })),
          treinos: [
            {
              id: idUnico('trn'),
              nome: 'Treino A · Superiores',
              duracao_completa: 50,
              duracao_express: 20,
              dias_semana: [1, 3, 5],
            },
            {
              id: idUnico('trn'),
              nome: 'Treino B · Inferiores & Core',
              duracao_completa: 50,
              duracao_express: 20,
              dias_semana: [0, 2, 4, 6],
            },
          ],
          materias: [
            { id: idUnico('mat'), nome: 'Cálculo II', prioridade: 3 },
            { id: idUnico('mat'), nome: 'Estrutura de Dados', prioridade: 2 },
          ],
          entregas: [
            {
              id: idUnico('ent'),
              titulo: 'Lista 3 de Cálculo (Moodle)',
              prazo: amanha,
              concluida: false,
            },
          ],
          diaAtual: null,
          expedienteEncerradoData: null,
          eventosXp: [],
          entregasPontuadas: [],
          preferencias: [],
          integracoes: INTEGRACOES_PADRAO,
        };
        const diaAtual = construirDiaHoje(base);
        return { ...base, diaAtual };
      }),

    adicionarPreferencia: (texto) =>
      atualizar((s) => ({
        preferencias: [...(s.preferencias ?? []), texto.trim()].filter(Boolean),
      })),

    marcarOnboardingConcluido: () =>
      atualizar(() => ({
        onboardingConcluido: true,
      })),

    atualizarIntegracoes: (patch) =>
      atualizar((s) => ({
        integracoes: { ...(s.integracoes ?? INTEGRACOES_PADRAO), ...patch },
      })),

    registrarPlaylistGerada: (playlist, treinoId) =>
      atualizar((s) => {
        const playlistsGeradas = [
          playlist,
          ...(s.playlistsGeradas ?? []).filter((p) => p.id !== playlist.id),
        ].slice(0, 20);

        const integracoesBase = s.integracoes ?? INTEGRACOES_PADRAO;
        let spotify = integracoesBase.spotify;
        if (playlist.criadaNoSpotify) {
          spotify = {
            ...spotify,
            ...(playlist.atividade === 'estudo' ? { playlistEstudo: playlist.webUrl } : {}),
            ...(playlist.atividade === 'treino' ? { playlistTreino: playlist.webUrl } : {}),
            ...(playlist.atividade === 'treino_leve'
              ? { playlistTreinoLeve: playlist.webUrl }
              : {}),
          };
        }

        const treinos =
          playlist.criadaNoSpotify && treinoId
            ? s.treinos.map((t) =>
                t.id === treinoId ? { ...t, playlist_spotify: playlist.webUrl } : t
              )
            : s.treinos;

        return {
          playlistsGeradas,
          integracoes: { ...integracoesBase, spotify },
          treinos,
        };
      }),

    importarEntregasIcal: (eventos) => {
      const agora = Date.now();
      const atuais = get().entregas;
      const uidsAtuais = new Set(atuais.map((e) => e.uid).filter(Boolean));
      const chavesAtuais = new Set(atuais.map((e) => `${e.titulo}|${e.prazo ?? ''}`));
      const novas: Entrega[] = [];

      for (const ev of eventos) {
        const ts = new Date(ev.inicioISO).getTime();
        if (ts < agora - 12 * 60 * 60 * 1000) continue; // ignora eventos muito antigos
        const chave = `${ev.titulo}|${ev.inicioISO}`;
        if (uidsAtuais.has(ev.uid) || chavesAtuais.has(chave)) continue;
        uidsAtuais.add(ev.uid);
        chavesAtuais.add(chave);
        novas.push({
          id: idUnico('ical'),
          titulo: ev.titulo,
          prazo: ev.inicioISO,
          concluida: false,
          uid: ev.uid,
        });
      }

      if (novas.length > 0) {
        atualizar((s) => {
          const entregas = [...s.entregas, ...novas];
          const next = { ...extrairDados(s), entregas };
          return { entregas, diaAtual: construirDiaHoje(next) };
        });
      }
      return novas.length;
    },

    limparTudo: (sincronizarNuvem = true) => {
      if (!sincronizarNuvem) cancelarSincronizacaoNuvem();
      atualizar(
        () => ({
          ...ESTADO_VAZIO,
          diaAtual: construirDiaHoje(ESTADO_VAZIO),
        }),
        { sincronizar: sincronizarNuvem }
      );
      set({ nuvemVerificada: true });
    },

    resetarSessao: () => {
      carregamentoSeq += 1;
      cancelarSincronizacaoNuvem();
      set({
        ...ESTADO_VAZIO,
        usuarioIdAtivo: 'convidado',
        hidratado: false,
        nuvemVerificada: false,
      });
    },
  };
});

export function buscarBlocoPorId(id?: string): Bloco | undefined {
  if (!id) return undefined;
  return useRotina.getState().diaAtual?.blocos.find((b) => b.id === id);
}

// Re-export utilitário para evitar import extra nas telas
export { minutosDeHora };
