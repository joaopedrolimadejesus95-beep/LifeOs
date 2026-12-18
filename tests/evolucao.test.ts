import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  calcularNivel,
  calcularSequencia,
  gerarEventosParaBloco,
  listarSelos,
  somarBarras,
  type EventoXpLocal,
} from '@/lib/evolucao';
import type { Bloco } from '@/types/dominio';

function criarEvento(parcial: Partial<EventoXpLocal>): EventoXpLocal {
  return {
    id: 'ev1',
    data: '2026-12-18',
    barra: 'foco',
    pontos: 10,
    motivo: 'Teste',
    criadoEm: '2026-12-18T12:00:00.000Z',
    ...parcial,
  };
}

describe('evolucao.ts', () => {
  it('calcula nível e progresso a cada 50 pontos', () => {
    assert.deepEqual(calcularNivel(0), {
      nivel: 1,
      progressoPct: 0,
      noNivel: 0,
      paraProximo: 50,
    });
    assert.deepEqual(calcularNivel(50), {
      nivel: 2,
      progressoPct: 0,
      noNivel: 0,
      paraProximo: 50,
    });
    assert.deepEqual(calcularNivel(125), {
      nivel: 3,
      progressoPct: 50,
      noNivel: 25,
      paraProximo: 25,
    });
  });

  it('soma pontos por barra corretamente', () => {
    const eventos: EventoXpLocal[] = [
      criarEvento({ barra: 'foco', pontos: 10 }),
      criarEvento({ barra: 'corpo', pontos: 8 }),
      criarEvento({ barra: 'consistencia', pontos: 4 }),
      criarEvento({ barra: 'foco', pontos: 5 }),
    ];
    assert.deepEqual(somarBarras(eventos), {
      foco: 15,
      corpo: 8,
      consistencia: 4,
    });
    assert.deepEqual(somarBarras([]), { foco: 0, corpo: 0, consistencia: 0 });
  });

  it('calcula sequência considerando atividade hoje ou ontem', () => {
    assert.equal(calcularSequencia([], '2026-12-18'), 0);

    const sequenciaHoje = [
      criarEvento({ data: '2026-12-18' }),
      criarEvento({ data: '2026-12-18' }), // duplicado no mesmo dia
      criarEvento({ data: '2026-12-17' }),
      criarEvento({ data: '2026-12-16' }),
    ];
    assert.equal(calcularSequencia(sequenciaHoje, '2026-12-18'), 3);

    const sequenciaOntem = [
      criarEvento({ data: '2026-12-17' }),
      criarEvento({ data: '2026-12-16' }),
    ];
    assert.equal(calcularSequencia(sequenciaOntem, '2026-12-18'), 2);

    const quebrada = [criarEvento({ data: '2026-12-15' })];
    assert.equal(calcularSequencia(quebrada, '2026-12-18'), 0);
  });

  it('gera eventos de XP conforme tipo e versão do bloco', () => {
    const descanso: Bloco = {
      id: 'b1',
      tipo: 'descanso',
      versao: 'micro',
      titulo: 'Descanso',
      duracao_min: 0,
      status: 'concluido',
    };
    const evDescanso = gerarEventosParaBloco(descanso, '2026-12-18');
    assert.equal(evDescanso.length, 1);
    assert.equal(evDescanso[0].barra, 'consistencia');
    assert.equal(evDescanso[0].pontos, 5);
    assert.equal(evDescanso[0].selo, 'descanso_consciente');

    const treinoExpress: Bloco = {
      id: 'b2',
      tipo: 'treino',
      versao: 'express',
      titulo: 'Corrida (express)',
      duracao_min: 20,
      status: 'concluido',
    };
    const evTreino = gerarEventosParaBloco(treinoExpress, '2026-12-18');
    assert.equal(evTreino.length, 2);
    assert.deepEqual(
      evTreino.map((e) => [e.barra, e.pontos, e.selo]),
      [
        ['corpo', 8, 'nao_faltou_cansado'],
        ['consistencia', 4, 'nao_faltou_cansado'],
      ]
    );

    const estudoCompleta: Bloco = {
      id: 'b3',
      tipo: 'estudo',
      versao: 'completa',
      titulo: 'Estudar Cálculo',
      duracao_min: 45,
      status: 'concluido',
    };
    const evEstudo = gerarEventosParaBloco(estudoCompleta, '2026-12-18');
    assert.deepEqual(
      evEstudo.map((e) => [e.barra, e.pontos, e.selo]),
      [
        ['foco', 10, undefined],
        ['consistencia', 3, undefined],
      ]
    );
  });

  it('lista selos conquistados corretamente', () => {
    const eventos: EventoXpLocal[] = [
      criarEvento({ selo: 'nao_faltou_cansado' }),
      criarEvento({ selo: 'descanso_consciente' }),
    ];
    const selos = listarSelos(eventos, 7);
    const mapa = Object.fromEntries(selos.map((s) => [s.id, s.conquistado]));
    assert.deepEqual(mapa, {
      primeiro_passo: true,
      nao_faltou_cansado: true,
      descanso_consciente: true,
      sequencia_3: true,
      sequencia_7: true,
    });

    const semSelos = listarSelos([], 0);
    assert.ok(semSelos.every((s) => !s.conquistado));
  });
});
