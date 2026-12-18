import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import {
  cadastrarUsuarioLocal,
  entrarUsuarioLocal,
} from '@/lib/bancoLocal';
import { iniciarListenerSupabaseAuth, type ResultadoBootstrap } from '@/lib/bootstrapAuth';
import { calcularSequencia, type EventoXpLocal } from '@/lib/evolucao';
import { normalizarAcaoGemini } from '@/lib/geminiChat';
import { parsearIcal, validarUrlIcalSegura } from '@/lib/ical';
import { interpretarMensagemLocal } from '@/lib/interpretadorChat';
import { atualizarAutorizacaoIaLgpd, lerConsentimentoLgpd, revogarConsentimentoLgpd } from '@/lib/lgpd';
import { gerarBlocosDoDia } from '@/lib/motor';
import { gerarDadosRetrospectiva } from '@/lib/retrospectiva';
import { playlistParaBloco, SPOTIFY_PADRAO } from '@/lib/spotify';
import { carregarRotinaNuvem, sincronizarRotinaNuvem } from '@/lib/syncSupabase';

describe('Regressão dos bugs corrigidos', () => {
  beforeEach(() => {
    const store = (globalThis as Record<string, unknown>).__ritmoMemStore as Map<string, string> | undefined;
    store?.clear();
  });

  it('lgpd: atualizarAutorizacaoIaLgpd(false) sem consentimento prévio não forja aceito=true', async () => {
    await revogarConsentimentoLgpd();
    const res = await atualizarAutorizacaoIaLgpd(false);
    assert.equal(res.aceito, false);
    assert.equal(res.autorizouIa, false);
    const lido = await lerConsentimentoLgpd();
    assert.equal(lido?.aceito, false);
  });

  it('ical: respeita TZID, rejeita rollover inválido, bloqueia [::1] e preserva \\\\n', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:tz-utc',
      'SUMMARY:Reunião\\\\nLiteral',
      'DTSTART;TZID=UTC:20261220T180000',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:rollover',
      'SUMMARY:Data impossível',
      'DTSTART:20260230T120000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');

    const eventos = parsearIcal(ics);
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0].inicioISO, '2026-12-20T18:00:00.000Z');
    assert.equal(eventos[0].titulo, 'Reunião\\nLiteral');

    assert.throws(() => validarUrlIcalSegura('https://[::1]/cal.ics'), /não permitido/);
    assert.throws(() => validarUrlIcalSegura('https://0.0.0.0/cal.ics'), /não permitido/);
  });

  it('evolucao: calcularSequencia com hojeISO vazio usa data atual em vez de ano 1900', () => {
    const d = new Date();
    const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const eventos: EventoXpLocal[] = [
      { id: '1', data: hoje, barra: 'foco', pontos: 10, motivo: 'Bloco', criadoEm: d.toISOString() },
    ];
    assert.equal(calcularSequencia(eventos, ''), 1);
  });

  it('interpretadorChat: trata acentos, trabalho de página, commute vs treino, treino pesado e ajuda', () => {
    const noite = interpretarMensagemLocal('Estudar Física à noite');
    assert.equal(noite.acoes[0]?.tipo, 'criar_materia');
    if (noite.acoes[0]?.tipo === 'criar_materia') {
      assert.equal(noite.acoes[0].nome, 'Física');
    }

    const entregaPag = interpretarMensagemLocal('Tenho trabalho de 2 a 3 páginas amanhã');
    assert.equal(entregaPag.acoes.some((a) => a.tipo === 'definir_trabalho'), false);
    assert.equal(entregaPag.acoes[0]?.tipo, 'criar_entrega');

    const trabETreino = interpretarMensagemLocal(
      'Trabalho das 8h às 17h, levo 40 min de volta e quero treinar musculação 5x'
    );
    const treino = trabETreino.acoes.find((a) => a.tipo === 'criar_treino');
    assert.ok(treino && treino.tipo === 'criar_treino');
    assert.equal(treino.duracao_completa, 50);
    assert.equal(treino.dias_semana.length, 5);

    const treinoPesado = interpretarMensagemLocal('Treino pesado hoje');
    assert.equal(treinoPesado.acoes.some((a) => a.tipo === 'reorganizar_dia'), false);

    const ajuda = interpretarMensagemLocal('Me ajuda com a lista de exercícios');
    assert.equal(ajuda.acoes.some((a) => a.tipo === 'criar_entrega'), false);
  });

  it('geminiChat: normalizarAcaoGemini sanitiza argumentos ausentes e rejeita ferramenta inválida', () => {
    const treino = normalizarAcaoGemini('criar_treino', { nome: 'Corrida' });
    assert.ok(treino && treino.tipo === 'criar_treino');
    assert.deepEqual(treino.dias_semana, [1, 3, 5]);
    assert.equal(treino.duracao_completa, 50);

    const entrega = normalizarAcaoGemini('criar_entrega', { titulo: 'Lista 1' });
    assert.ok(entrega && entrega.tipo === 'criar_entrega');
    assert.equal(entrega.dias_prazo, 3);

    const pl = normalizarAcaoGemini('criar_playlist_spotify', {});
    assert.ok(pl && pl.tipo === 'criar_playlist_spotify');
    assert.deepEqual(pl.faixas, []);

    assert.equal(normalizarAcaoGemini('ferramenta_desconhecida', {}), null);
  });

  it('motor: não retrocede cursor após 22:15 e ignora prazo inválido', () => {
    const agora = new Date(2026, 11, 18, 22, 30, 0);
    const blocos = gerarBlocosDoDia({
      data: '2026-12-18',
      diaSemana: 5,
      modo: 'sobrevivencia',
      treinos: [],
      materias: [{ id: 'm1', nome: 'Cálculo', prioridade: 3 }],
      entregas: [{ id: 'e1', titulo: 'Inválida', prazo: 'data-ruim', concluida: false }],
      agora,
    });
    assert.equal(blocos.length, 1);
    assert.ok(blocos[0].inicio === '22:30' || blocos[0].inicio === null);
  });

  it('retrospectiva e spotify: normaliza Micro-passo, ignora entrega avulsa em minutos e faz trim', () => {
    const agora = new Date();
    const hoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(
      agora.getDate()
    ).padStart(2, '0')}`;
    const r = gerarDadosRetrospectiva({
      periodo: 'semana',
      entregas: [],
      hoje: agora,
      eventosXp: [
        {
          id: 'xp1',
          data: hoje,
          barra: 'foco',
          pontos: 10,
          motivo: 'Micro-passo: Estudar Cálculo II',
          duracaoMin: 5,
          categoria: 'estudo',
          criadoEm: agora.toISOString(),
        },
        {
          id: 'xp2',
          data: hoje,
          barra: 'foco',
          pontos: 15,
          motivo: 'Entrega: Lista 1',
          duracaoMin: 0,
          categoria: 'entrega',
          criadoEm: agora.toISOString(),
        },
      ],
    });
    assert.equal(r.totalMinutos, 5);
    assert.equal(r.estudosFeitos, 1);
    assert.equal(r.destaquePrincipal, 'Cálculo II');

    assert.equal(
      playlistParaBloco('treino', { playlistEstudo: '  ', playlistTreino: '   ' }),
      SPOTIFY_PADRAO.playlistTreino
    );
  });

  it('syncSupabase: preserva vínculos de blocos e aborta quando PostgREST retorna error', async () => {
    const clienteErro = {
      auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
      from: () => ({
        select() { return this; },
        eq() { return this; },
        order() { return this; },
        in() { return this; },
        maybeSingle: async () => ({ data: null, error: { message: 'falha de rede' } }),
        then: (fn: (v: unknown) => unknown) =>
          Promise.resolve({ data: null, error: { message: 'falha de rede' } }).then(fn),
      }),
    };
    const res = await carregarRotinaNuvem(clienteErro, { ignorarCheckConfig: true });
    assert.equal(res, null);

    // Garante que sincronizarRotinaNuvem não grava quando params.usuarioId difere do uid autenticado
    let tentouGravar = false;
    const clienteOutroUser = {
      auth: { getUser: async () => ({ data: { user: { id: 'u_outro' } } }) },
      from: () => {
        tentouGravar = true;
        return clienteErro.from();
      },
    };
    await sincronizarRotinaNuvem(
      {
        usuarioId: 'u_origem',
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
      clienteOutroUser,
      { ignorarCheckConfig: true }
    );
    assert.equal(tentouGravar, false);
  });

  it('bancoLocal: contador de tentativas zera após expirar bloqueio de 1 min', async () => {
    const email = `lock_${Date.now()}@lifeos.app`;
    await cadastrarUsuarioLocal({ nome: 'Teste Lock', email, senha: 'correta123' });

    for (let i = 0; i < 4; i++) {
      await assert.rejects(() => entrarUsuarioLocal({ email, senha: 'errada' }), /inválidos/);
    }
    await assert.rejects(() => entrarUsuarioLocal({ email, senha: 'errada' }), /Aguarde 1 minuto/);

    // Simula expiração do bloqueio no storage em memória
    const mem = (globalThis as Record<string, unknown>).__ritmoMemStore as Map<string, string> | undefined;
    if (mem) {
      const chave = 'lifeos_db_bloqueios_v1';
      const mapa = JSON.parse(mem.get(chave) ?? '{}') as Record<string, { tentativas: number; bloqueadoAte: number }>;
      if (mapa[email]) {
        mapa[email].bloqueadoAte = Date.now() - 1000;
        mem.set(chave, JSON.stringify(mapa));
      }
      // Após o bloqueio expirar, 1 erro apenas volta para "inválidos" em vez de re-bloquear imediatamente
      await assert.rejects(() => entrarUsuarioLocal({ email, senha: 'errada' }), /E-mail ou senha inválidos/);
    }
  });

  it('bootstrapAuth: resolve INITIAL_SESSION nulo e timeout sem travar carregamento', async () => {
    const eventos: ResultadoBootstrap[] = [];
    let cbRegistrado: ((evento: string, sessao: null) => void) | null = null;

    const cancelar1 = iniciarListenerSupabaseAuth({
      auth: {
        onAuthStateChange: (cb) => {
          cbRegistrado = cb as (evento: string, sessao: null) => void;
          queueMicrotask(() => cb('INITIAL_SESSION', null));
          return { data: { subscription: { unsubscribe: () => {} } } };
        },
        getSession: async () => ({ data: { session: null } }),
      },
      aoResolver: (res) => eventos.push(res),
      timeoutMs: 50,
    });

    await new Promise((r) => setTimeout(r, 20));
    cancelar1();
    assert.ok(cbRegistrado !== null);
    assert.deepEqual(eventos, [{ tipo: 'sem_sessao' }]);

    // Caso getSession nunca resolva (offline/storage preso), timeout garante destravar
    const eventosTimeout: ResultadoBootstrap[] = [];
    const cancelar2 = iniciarListenerSupabaseAuth({
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        getSession: () => new Promise(() => {}),
      },
      aoResolver: (res) => eventosTimeout.push(res),
      timeoutMs: 30,
    });

    await new Promise((r) => setTimeout(r, 60));
    cancelar2();
    assert.deepEqual(eventosTimeout, [{ tipo: 'sem_sessao' }]);
  });
});
