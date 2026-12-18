import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { EventoXpLocal } from '@/lib/evolucao';
import { gerarDadosRetrospectiva } from '@/lib/retrospectiva';

describe('retrospectiva.ts', () => {
  const hoje = new Date(2026, 11, 18, 12, 0); // 2026-12-18

  const eventos: EventoXpLocal[] = [
    {
      id: '1',
      data: '2026-12-18',
      barra: 'corpo',
      pontos: 8,
      motivo: 'Treino express',
      selo: 'nao_faltou_cansado',
      criadoEm: '2026-12-18T10:00:00Z',
    },
    {
      id: '2',
      data: '2026-12-18',
      barra: 'consistencia',
      pontos: 4,
      motivo: 'Constância',
      selo: 'nao_faltou_cansado',
      criadoEm: '2026-12-18T10:00:00Z',
    },
    {
      id: '3',
      data: '2026-12-17',
      barra: 'foco',
      pontos: 10,
      motivo: 'Estudar Cálculo',
      criadoEm: '2026-12-17T20:00:00Z',
    },
    {
      id: '4',
      data: '2026-12-17',
      barra: 'consistencia',
      pontos: 3,
      motivo: 'Constância',
      criadoEm: '2026-12-17T20:00:00Z',
    },
    {
      id: '5',
      data: '2026-12-01', // fora dos últimos 7 dias, dentro dos 30 dias
      barra: 'foco',
      pontos: 10,
      motivo: 'Estudar Redes',
      criadoEm: '2026-12-01T20:00:00Z',
    },
  ];

  it('filtra eventos dos últimos 7 dias e calcula métricas e frase', () => {
    const res = gerarDadosRetrospectiva({
      eventosXp: eventos,
      entregas: [{ id: 'e1', titulo: 'Lista 1', concluida: true }],
      periodo: 'semana',
      hoje,
    });

    assert.equal(res.rotuloPeriodo, 'ÚLTIMOS 7 DIAS');
    assert.equal(res.tituloArquetipo, 'CORPO & MENTE');
    assert.equal(res.sequenciaDias, 2);
    assert.equal(res.diasAtivos, 2);
    assert.equal(res.diasModoAdaptado, 1);
    assert.equal(res.corpoXp, 8);
    assert.equal(res.focoXp, 10);
    assert.equal(res.consistenciaXp, 7);
    assert.equal(res.xpTotal, 25);
    assert.equal(res.entregasConcluidas, 1);
    assert.equal(res.fraseDestaque, 'Trabalho, treino e estudos avançando no mesmo ritmo.');
  });

  it('inclui eventos mais antigos quando o período é mês ou tudo', () => {
    const mes = gerarDadosRetrospectiva({
      eventosXp: eventos,
      entregas: [],
      periodo: 'mes',
      hoje,
    });
    assert.equal(mes.diasAtivos, 3);
    assert.equal(mes.focoXp, 20);
    assert.equal(mes.xpTotal, 35);
  });
});
