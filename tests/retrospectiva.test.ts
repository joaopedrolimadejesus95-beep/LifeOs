import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { EventoXpLocal } from '@/lib/evolucao';
import { formatarMinutos, gerarDadosRetrospectiva } from '@/lib/retrospectiva';

describe('retrospectiva.ts', () => {
  const hoje = new Date(2026, 11, 18, 12, 0); // 2026-12-18

  const eventos: EventoXpLocal[] = [
    {
      id: '1',
      data: '2026-12-18',
      barra: 'corpo',
      pontos: 8,
      motivo: 'Treino A (express)',
      selo: 'nao_faltou_cansado',
      duracaoMin: 20,
      categoria: 'treino',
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
      motivo: 'Estudar Cálculo II',
      duracaoMin: 45,
      categoria: 'estudo',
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
      motivo: 'Estudar Cálculo II',
      duracaoMin: 45,
      categoria: 'estudo',
      criadoEm: '2026-12-01T20:00:00Z',
    },
  ];

  it('formata horas e minutos corretamente', () => {
    assert.equal(formatarMinutos(0), '0 min');
    assert.equal(formatarMinutos(45), '45 min');
    assert.equal(formatarMinutos(120), '2h');
    assert.equal(formatarMinutos(65), '1h 05m');
  });

  it('gera métricas reais estilo Spotify Wrapped para 7 dias (sem XP)', () => {
    const res = gerarDadosRetrospectiva({
      eventosXp: eventos,
      entregas: [{ id: 'e1', titulo: 'Lista 1', concluida: true }],
      periodo: 'semana',
      hoje,
    });

    assert.equal(res.rotuloPeriodo, 'RESUMO DA SEMANA');
    assert.equal(res.vibeTitulo, 'Mente & Corpo');
    assert.equal(res.sequenciaDias, 2);
    assert.equal(res.diasAtivos, 2);
    assert.equal(res.diasModoAdaptado, 1);
    assert.equal(res.treinosFeitos, 1);
    assert.equal(res.estudosFeitos, 1);
    assert.equal(res.totalMinutos, 65);
    assert.equal(res.tempoFormatado, '1h 05m');
    assert.equal(res.entregasConcluidas, 1);
  });

  it('inclui eventos mais antigos no período mensal e identifica destaque principal', () => {
    const mes = gerarDadosRetrospectiva({
      eventosXp: eventos,
      entregas: [],
      periodo: 'mes',
      hoje,
    });
    assert.equal(mes.diasAtivos, 3);
    assert.equal(mes.estudosFeitos, 2);
    assert.equal(mes.totalMinutos, 110);
    assert.equal(mes.tempoFormatado, '1h 50m');
    assert.equal(mes.destaquePrincipal, 'Cálculo II');
  });
});
