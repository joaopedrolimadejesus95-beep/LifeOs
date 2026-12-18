import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  aplicarAcoesChat,
  aplicarAcoesChatAsync,
  enviarParaAssistente,
  interpretarMensagemLocal,
  type AcaoChat,
} from '@/lib/interpretadorChat';
import { useRotina } from '@/stores/rotina';

describe('interpretadorChat.ts', () => {
  it('interpreta definição de trabalho com deslocamento e dias pesados', () => {
    const res = interpretarMensagemLocal(
      'Trabalho das 8h às 17h, levo 40 min de volta, terça e quinta pesados'
    );
    assert.equal(res.origem, 'local');
    assert.equal(res.acoes.length, 1);
    assert.deepEqual(res.acoes[0], {
      tipo: 'definir_trabalho',
      inicio: '08:00',
      fim: '17:00',
      deslocamento_min: 40,
      dias_pesados: [2, 4],
      resumo: 'Trabalho Seg–Sex 08:00–17:00 (+40 min volta) com dias pesados marcados',
    });
  });

  it('interpreta reorganização do dia por cansaço e horário real', () => {
    const res = interpretarMensagemLocal('Hoje saio às 19h30 e tô morto');
    assert.equal(res.acoes.length, 1);
    assert.equal(res.acoes[0].tipo, 'reorganizar_dia');
    if (res.acoes[0].tipo === 'reorganizar_dia') {
      assert.equal(res.acoes[0].energia, 'baixa');
      assert.equal(res.acoes[0].fim_real, '19:30');
    }
  });

  it('interpreta descanso planejado', () => {
    const res = interpretarMensagemLocal('Quero descansar hoje');
    assert.equal(res.acoes.some((a) => a.tipo === 'descanso_planejado'), true);
  });

  it('interpreta criação de treino com frequência e dias da semana', () => {
    const musculacao = interpretarMensagemLocal('Quero treinar musculação 3x na semana');
    assert.equal(musculacao.acoes[0].tipo, 'criar_treino');
    if (musculacao.acoes[0].tipo === 'criar_treino') {
      assert.equal(musculacao.acoes[0].nome, 'Musculação');
      assert.deepEqual(musculacao.acoes[0].dias_semana, [1, 3, 5]);
    }

    const corrida = interpretarMensagemLocal('Corrida terça e quinta');
    assert.equal(corrida.acoes[0].tipo, 'criar_treino');
    if (corrida.acoes[0].tipo === 'criar_treino') {
      assert.equal(corrida.acoes[0].nome, 'Corrida');
      assert.deepEqual(corrida.acoes[0].dias_semana, [2, 4]);
    }
  });

  it('interpreta entregas e matérias', () => {
    const entrega = interpretarMensagemLocal('Prova de Cálculo amanhã');
    assert.equal(entrega.acoes[0].tipo, 'criar_entrega');
    if (entrega.acoes[0].tipo === 'criar_entrega') {
      assert.equal(entrega.acoes[0].titulo, 'Prova de Cálculo amanhã');
      assert.equal(entrega.acoes[0].dias_prazo, 1);
    }

    const materia = interpretarMensagemLocal('Estudar Álgebra Linear difícil');
    assert.equal(materia.acoes[0].tipo, 'criar_materia');
    if (materia.acoes[0].tipo === 'criar_materia') {
      assert.equal(materia.acoes[0].nome, 'Álgebra Linear difícil');
      assert.equal(materia.acoes[0].prioridade, 3);
    }
  });

  it('interpreta preferência explícita e retorna ajuda quando não entende', () => {
    const pref = interpretarMensagemLocal('Nunca marco nada aos domingos');
    assert.equal(pref.acoes[0].tipo, 'salvar_preferencia');

    const vazio = interpretarMensagemLocal('olá tudo bem');
    assert.equal(vazio.acoes.length, 0);
    assert.match(vazio.respostaTexto, /Não consegui identificar/);
  });

  it('usa interpretador local em enviarParaAssistente quando Supabase não está configurado', async () => {
    const res = await enviarParaAssistente('Estudar Cálculo II');
    assert.equal(res.origem, 'local');
    assert.equal(res.acoes[0].tipo, 'criar_materia');
  });

  it('separa múltiplas matérias, entende duração do treino, 1h de trânsito e dia caótico', () => {
    const mats = interpretarMensagemLocal('Quero estudar Cálculo II, Física e Estrutura de Dados');
    assert.equal(mats.acoes.length, 3);
    assert.deepEqual(
      mats.acoes.map((a) => (a.tipo === 'criar_materia' ? a.nome : '')),
      ['Cálculo II', 'Física', 'Estrutura de Dados']
    );

    const trabTreino = interpretarMensagemLocal(
      'Trabalho das 9h às 18h, 1h de trânsito e treino de corrida 40 min'
    );
    assert.equal(trabTreino.acoes[0].tipo, 'definir_trabalho');
    if (trabTreino.acoes[0].tipo === 'definir_trabalho') {
      assert.equal(trabTreino.acoes[0].deslocamento_min, 60);
    }
    assert.equal(trabTreino.acoes[1].tipo, 'criar_treino');
    if (trabTreino.acoes[1].tipo === 'criar_treino') {
      assert.equal(trabTreino.acoes[1].nome, 'Corrida');
      assert.equal(trabTreino.acoes[1].duracao_completa, 40);
      assert.equal(trabTreino.acoes[1].duracao_express, 16);
    }

    const caotico = interpretarMensagemLocal('Dia caótico hoje');
    assert.equal(caotico.acoes[0].tipo, 'dia_caotico');

    const consulta = interpretarMensagemLocal('O que tenho hoje?');
    assert.equal(consulta.acoes.length, 0);
    assert.match(consulta.respostaTexto, /rotina ainda está vazia/i);

    const rem = interpretarMensagemLocal('Remover matéria Química');
    assert.equal(rem.acoes.length, 0);
    assert.match(rem.respostaTexto, /Não encontrei nenhuma matéria/);
  });

  it('aplica lote de ações na store via aplicarAcoesChat', () => {
    const estado = useRotina.getState() as unknown as {
      chamadas: { metodo: string; args: unknown[] }[];
    };
    estado.chamadas.length = 0;

    const acoes: AcaoChat[] = [
      {
        tipo: 'definir_trabalho',
        inicio: '08:00',
        fim: '17:00',
        deslocamento_min: 30,
        dias_pesados: [2],
        resumo: 'Trabalho',
      },
      {
        tipo: 'criar_treino',
        nome: 'Corrida',
        duracao_completa: 50,
        duracao_express: 20,
        dias_semana: [1, 3],
        resumo: 'Corrida',
      },
      { tipo: 'criar_materia', nome: 'Física', prioridade: 3, resumo: 'Física' },
      { tipo: 'criar_entrega', titulo: 'Prova', dias_prazo: 2, resumo: 'Prova' },
      { tipo: 'reorganizar_dia', energia: 'baixa', fim_real: '19:00', resumo: 'Reorg' },
      { tipo: 'reorganizar_dia', energia: 'media', resumo: 'Reorg 2' },
      { tipo: 'descanso_planejado', resumo: 'Descanso' },
      { tipo: 'salvar_preferencia', texto: 'Prefiro manhã', resumo: 'Pref' },
    ];

    aplicarAcoesChat(acoes);

    assert.deepEqual(
      estado.chamadas.map((c) => c.metodo),
      [
        'aplicarHorarioPadraoSemana',
        'adicionarTreino',
        'adicionarMateria',
        'adicionarEntrega',
        'registrarFimExpediente',
        'recalcularDiaHoje',
        'ativarDescansoPlanejado',
        'adicionarPreferencia',
      ]
    );
  });

  it('sugere playlist personalizada e plano de estudos local conforme a rotina', async () => {
    const estado = useRotina.getState() as unknown as {
      materias: { id: string; nome: string; prioridade: 1 | 2 | 3 }[];
      chamadas: { metodo: string; args: unknown[] }[];
    };
    estado.chamadas.length = 0;
    estado.materias = [{ id: 'm1', nome: 'Redes', prioridade: 3 }];

    const estudo = interpretarMensagemLocal('Me ajuda a estudar o que tenho hoje');
    assert.equal(estudo.acoes.length, 0);
    assert.match(estudo.respostaTexto, /Redes/);

    const playlist = interpretarMensagemLocal('Cria uma playlist de rock pro meu treino');
    assert.equal(playlist.acoes.length, 1);
    assert.equal(playlist.acoes[0].tipo, 'criar_playlist_spotify');
    if (playlist.acoes[0].tipo === 'criar_playlist_spotify') {
      assert.equal(playlist.acoes[0].atividade, 'treino');
      assert.match(playlist.acoes[0].estilo, /Rock/i);
      assert.equal(playlist.acoes[0].faixas.length >= 6, true);
    }

    const resAsync = await aplicarAcoesChatAsync([
      ...playlist.acoes,
      {
        tipo: 'atualizar_treino',
        id: 't1',
        dias_semana: [2, 4],
        resumo: 'Mudar treino para terça e quinta',
      },
      {
        tipo: 'gerenciar_bloco_hoje',
        bloco_id: 'b1',
        acao_bloco: 'concluir',
        resumo: 'Concluir bloco de hoje',
      },
    ]);
    assert.equal(resAsync.playlistsCriadas.length, 1);
    assert.equal(
      estado.chamadas.some((c) => c.metodo === 'registrarPlaylistGerada'),
      true
    );
    assert.equal(
      estado.chamadas.some((c) => c.metodo === 'atualizarTreino'),
      true
    );
    assert.equal(
      estado.chamadas.some((c) => c.metodo === 'concluirBloco'),
      true
    );

    estado.materias = [];
  });
});
