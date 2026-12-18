import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SPOTIFY_PADRAO } from '@/lib/spotify';
import { carregarRotinaNuvem, sincronizarRotinaNuvem, type ParamsSyncNuvem } from '@/lib/syncSupabase';

type Row = Record<string, unknown>;

function criarMockSupabase(uid = 'user_123') {
  const tabelas: Record<string, Row[]> = {
    perfis: [
      { id: uid, nome: 'João', horario_email: '07:30:00', email_diario: true, email_semanal: true },
    ],
    janelas_trabalho: [],
    treinos: [],
    materias: [],
    entregas: [],
    preferencias: [],
    integracoes: [],
    dias: [],
    blocos: [],
    eventos_xp: [],
  };
  let seqId = 1;

  function makeQuery(tabela: string) {
    let op: 'select' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: Row | Row[] = [];
    let onConflictCols: string[] = [];
    const filtros: ((r: Row) => boolean)[] = [];
    let singleMode = false;

    const executar = (): { data: Row[] | Row | null; error: null } => {
      const lista = tabelas[tabela] ?? (tabelas[tabela] = []);

      if (op === 'select') {
        const encontrados = lista.filter((r) => filtros.every((fn) => fn(r)));
        return { data: singleMode ? (encontrados[0] ?? null) : [...encontrados], error: null };
      }

      if (op === 'update') {
        const patch = payload as Row;
        const atualizados: Row[] = [];
        for (let i = 0; i < lista.length; i++) {
          if (filtros.every((fn) => fn(lista[i]))) {
            lista[i] = { ...lista[i], ...patch };
            atualizados.push(lista[i]);
          }
        }
        return { data: singleMode ? (atualizados[0] ?? null) : atualizados, error: null };
      }

      if (op === 'delete') {
        const restantes = lista.filter((r) => !filtros.every((fn) => fn(r)));
        tabelas[tabela] = restantes;
        return { data: [], error: null };
      }

      // upsert
      const itens = Array.isArray(payload) ? payload : [payload];
      const resultado: Row[] = [];
      for (const item of itens) {
        const idx =
          onConflictCols.length > 0
            ? lista.findIndex((r) =>
                onConflictCols.every((col) => String(r[col] ?? '') === String(item[col] ?? ''))
              )
            : -1;
        if (idx >= 0) {
          lista[idx] = { ...lista[idx], ...item };
          resultado.push(lista[idx]);
        } else {
          const novo = { id: `pg_${seqId++}`, ...item };
          lista.push(novo);
          resultado.push(novo);
        }
      }
      return { data: singleMode ? (resultado[0] ?? null) : resultado, error: null };
    };

    const builder = {
      select() {
        return builder;
      },
      order() {
        return builder;
      },
      eq(col: string, val: unknown) {
        filtros.push((r) => r[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        const set = new Set(vals);
        filtros.push((r) => set.has(r[col]));
        return builder;
      },
      update(patch: Row) {
        op = 'update';
        payload = patch;
        return builder;
      },
      upsert(rows: Row | Row[], opts?: { onConflict?: string }) {
        op = 'upsert';
        payload = rows;
        onConflictCols = (opts?.onConflict ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      maybeSingle() {
        singleMode = true;
        return Promise.resolve(executar());
      },
      then<TResult1 = { data: Row[] | Row | null; error: null }>(
        onfulfilled?: ((value: { data: Row[] | Row | null; error: null }) => TResult1) | null
      ) {
        return Promise.resolve(executar()).then(onfulfilled ?? undefined);
      },
    };

    return builder;
  }

  return {
    tabelas,
    cliente: {
      auth: {
        getUser: async () => ({ data: { user: { id: uid } } }),
      },
      from: (tabela: string) => makeQuery(tabela),
    },
  };
}

describe('syncSupabase.ts', () => {
  it('sincroniza rotina completa sem duplicar e carrega mapeando uid e HH:MM', async () => {
    const { cliente, tabelas } = criarMockSupabase();
    const hoje = new Date();
    const hojeISO = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(
      hoje.getDate()
    ).padStart(2, '0')}`;

    const payload: ParamsSyncNuvem = {
      janelas: [
        {
          id: 'jan_1',
          dia_semana: 1,
          inicio: '08:00',
          fim: '17:00',
          deslocamento_min: 30,
          dia_pesado: false,
        },
      ],
      treinos: [
        {
          id: 'trn_1',
          nome: 'Musculação',
          duracao_completa: 50,
          duracao_express: 20,
          dias_semana: [1, 3, 5],
        },
      ],
      materias: [{ id: 'mat_1', nome: 'Cálculo II', prioridade: 3, ultimo_estudo: hojeISO }],
      entregas: [
        {
          id: 'ical_1',
          titulo: 'Lista Moodle',
          prazo: '2026-12-20T23:59:00.000Z',
          concluida: false,
          uid: 'moodle-uid-99',
        },
      ],
      preferencias: ['Gosto musical: rock nacional', 'Gosto musical: rock nacional'],
      eventosXp: [
        {
          id: 'xp_1',
          data: hojeISO,
          barra: 'foco',
          pontos: 10,
          motivo: 'Cálculo II',
          selo: 'nao_faltou_cansado',
          duracaoMin: 25,
          categoria: 'estudo',
          criadoEm: new Date().toISOString(),
        },
      ],
      diaAtual: {
        id: 'dia_1',
        data: hojeISO,
        modo: 'reduzido',
        energia: 'media',
        descanso_planejado: false,
        expediente_fim_real: null,
        blocos: [
          {
            id: 'bloco_1',
            tipo: 'estudo',
            versao: 'express',
            titulo: 'Revisão Cálculo II',
            inicio: '18:00',
            duracao_min: 25,
            status: 'concluido',
            nota: 'Parei na lista 2',
          },
        ],
      },
      moodleIcalUrl: 'https://moodle.exemplo.edu/ical',
      spotify: { ...SPOTIFY_PADRAO, playlistEstudo: 'https://open.spotify.com/playlist/abc' },
      playlistsGeradas: [
        {
          id: 'pl_1',
          nome: 'Foco Rock',
          atividade: 'estudo',
          estilo: 'Rock leve',
          descricao: 'Estudo',
          webUrl: 'https://open.spotify.com/playlist/abc',
          criadaNoSpotify: true,
          faixas: [],
          criadaEm: new Date().toISOString(),
        },
      ],
      emailResumo: { ativo: true, horario: '07:00', semanalDomingo: false },
    };

    // Sincroniza 2x para garantir idempotência
    await sincronizarRotinaNuvem(payload, cliente, { ignorarCheckConfig: true });
    await sincronizarRotinaNuvem(payload, cliente, { ignorarCheckConfig: true });

    assert.equal(tabelas.treinos.length, 1);
    assert.equal(tabelas.materias.length, 1);
    assert.equal(tabelas.preferencias.length, 1);
    assert.equal(tabelas.eventos_xp.length, 1);
    assert.equal(tabelas.blocos.length, 1);
    assert.equal(tabelas.integracoes.length, 2);

    const carregado = await carregarRotinaNuvem(cliente, { ignorarCheckConfig: true });
    assert.ok(carregado);
    assert.equal(carregado.treinos[0].id, 'trn_1');
    assert.equal(carregado.entregas[0].uid, 'moodle-uid-99');
    assert.equal(carregado.preferencias[0], 'Gosto musical: rock nacional');
    assert.equal(carregado.eventosXp.length, 1);
    assert.equal(carregado.diaAtual?.blocos[0].nota, 'Parei na lista 2');
    assert.equal(carregado.moodleIcalUrl, 'https://moodle.exemplo.edu/ical');
    assert.equal(carregado.playlistsGeradas?.length, 1);
    assert.equal(carregado.emailResumo?.horario, '07:00');
  });

  it('remove registros da nuvem quando o usuário apaga o último item localmente', async () => {
    const { cliente, tabelas } = criarMockSupabase();

    await sincronizarRotinaNuvem(
      {
        janelas: [
          {
            id: 'jan_1',
            dia_semana: 1,
            inicio: '08:00',
            fim: '17:00',
            deslocamento_min: 0,
            dia_pesado: false,
          },
        ],
        treinos: [
          {
            id: 'trn_1',
            nome: 'Corrida',
            duracao_completa: 40,
            duracao_express: 20,
            dias_semana: [1, 3],
          },
        ],
        materias: [{ id: 'mat_1', nome: 'Redes', prioridade: 2 }],
        entregas: [{ id: 'ent_1', titulo: 'Prova', prazo: null, concluida: false }],
        preferencias: ['Sem treino domingo'],
        eventosXp: [],
        diaAtual: null,
        moodleIcalUrl: '',
        spotify: SPOTIFY_PADRAO,
        playlistsGeradas: [],
        emailResumo: { ativo: true, horario: '07:30', semanalDomingo: true },
      },
      cliente,
      { ignorarCheckConfig: true }
    );

    assert.equal(tabelas.treinos.length, 1);
    assert.equal(tabelas.materias.length, 1);
    assert.equal(tabelas.entregas.length, 1);
    assert.equal(tabelas.preferencias.length, 1);

    // Apaga todos os itens localmente
    await sincronizarRotinaNuvem(
      {
        janelas: [],
        treinos: [],
        materias: [],
        entregas: [],
        preferencias: [],
        eventosXp: [],
        diaAtual: null,
        moodleIcalUrl: '',
        spotify: SPOTIFY_PADRAO,
        playlistsGeradas: [],
        emailResumo: { ativo: true, horario: '07:30', semanalDomingo: true },
      },
      cliente,
      { ignorarCheckConfig: true }
    );

    assert.equal(tabelas.janelas_trabalho.length, 0);
    assert.equal(tabelas.treinos.length, 0);
    assert.equal(tabelas.materias.length, 0);
    assert.equal(tabelas.entregas.length, 0);
    assert.equal(tabelas.preferencias.length, 0);
  });
});
