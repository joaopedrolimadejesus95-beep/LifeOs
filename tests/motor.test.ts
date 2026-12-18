import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  calcularJanelaLivre,
  dataLocalISO,
  definirModoDia,
  formatarJanelaTrabalho,
  gerarBlocosDoDia,
  horaDeMinutos,
  minutosDeHora,
  resumoModo,
} from '@/lib/motor';
import type { Entrega, JanelaTrabalho, Materia, Treino } from '@/types/dominio';

describe('motor.ts', () => {
  describe('utilitários de data e hora', () => {
    it('formata dataLocalISO com padding de zeros', () => {
      assert.equal(dataLocalISO(new Date(2026, 0, 5, 14, 30)), '2026-01-05');
      assert.equal(dataLocalISO(new Date(2026, 11, 18, 23, 59)), '2026-12-18');
    });

    it('converte HH:MM para minutos e vice-versa', () => {
      assert.equal(minutosDeHora('08:30'), 510);
      assert.equal(minutosDeHora('00:00'), 0);
      assert.equal(horaDeMinutos(510), '08:30');
      assert.equal(horaDeMinutos(-15), '00:00');
      assert.equal(horaDeMinutos(1500), '23:59');
    });
  });

  describe('calcularJanelaLivre', () => {
    it('usa 09:00 como início quando não há janela de trabalho', () => {
      const res = calcularJanelaLivre({ agora: new Date(2026, 11, 19, 8, 0) });
      assert.equal(res.inicioLivreMin, 9 * 60);
      assert.equal(res.janelaLivreMin, 22 * 60 + 30 - 9 * 60);
    });

    it('soma deslocamento ao fim do expediente', () => {
      const janela: JanelaTrabalho = {
        id: 'j1',
        dia_semana: 1,
        inicio: '08:00',
        fim: '17:00',
        deslocamento_min: 30,
        dia_pesado: false,
      };
      const res = calcularJanelaLivre({
        janela,
        agora: new Date(2026, 11, 14, 12, 0),
      });
      assert.equal(res.inicioLivreMin, 17 * 60 + 30);
      assert.equal(res.janelaLivreMin, 5 * 60);
    });

    it('respeita fimReal e agora posterior ao expediente', () => {
      const janela: JanelaTrabalho = {
        id: 'j1',
        dia_semana: 1,
        inicio: '08:00',
        fim: '17:00',
        deslocamento_min: 30,
        dia_pesado: false,
      };

      const comFimReal = calcularJanelaLivre({
        janela,
        fimReal: '19:00',
        agora: new Date(2026, 11, 14, 18, 0),
      });
      assert.equal(comFimReal.inicioLivreMin, 19 * 60 + 30);
      assert.equal(comFimReal.janelaLivreMin, 3 * 60);

      const aposFimDoDia = calcularJanelaLivre({
        janela,
        agora: new Date(2026, 11, 14, 23, 0),
      });
      assert.equal(aposFimDoDia.janelaLivreMin, 0);
    });
  });

  describe('definirModoDia', () => {
    it('retorna sobrevivencia para energia baixa ou menos de 60 min livres', () => {
      assert.equal(definirModoDia('baixa', 300, false), 'sobrevivencia');
      assert.equal(definirModoDia('alta', 45, false), 'sobrevivencia');
    });

    it('retorna reduzido para energia media, janela < 120 min ou dia pesado', () => {
      assert.equal(definirModoDia('media', 240, false), 'reduzido');
      assert.equal(definirModoDia('alta', 90, false), 'reduzido');
      assert.equal(definirModoDia('alta', 240, true), 'reduzido');
    });

    it('retorna padrao quando energia é alta/nula com >= 120 min e dia não pesado', () => {
      assert.equal(definirModoDia('alta', 180, false), 'padrao');
      assert.equal(definirModoDia(null, 120, false), 'padrao');
    });
  });

  describe('gerarBlocosDoDia', () => {
    const agora = new Date(2026, 11, 14, 10, 0); // segunda-feira (diaSemana = 1)
    const janela: JanelaTrabalho = {
      id: 'j1',
      dia_semana: 1,
      inicio: '08:00',
      fim: '17:00',
      deslocamento_min: 30,
      dia_pesado: false,
    };
    const treinos: Treino[] = [
      {
        id: 't1',
        nome: 'Musculação',
        duracao_completa: 50,
        duracao_express: 20,
        dias_semana: [1, 3, 5],
      },
    ];
    const materias: Materia[] = [
      { id: 'm1', nome: 'Redes', prioridade: 1, ultimo_estudo: '2026-12-01' },
      { id: 'm2', nome: 'Cálculo II', prioridade: 3, ultimo_estudo: '2026-12-10' },
      { id: 'm3', nome: 'Física', prioridade: 3, ultimo_estudo: '2026-12-05' },
    ];
    const entregas: Entrega[] = [
      {
        id: 'e1',
        titulo: 'Lista já concluída',
        prazo: new Date(agora.getTime() + 5 * 60 * 60 * 1000).toISOString(),
        concluida: true,
      },
      {
        id: 'e2',
        titulo: 'Prova distante',
        prazo: new Date(agora.getTime() + 72 * 60 * 60 * 1000).toISOString(),
        concluida: false,
      },
      {
        id: 'e3',
        titulo: 'Trabalho urgente',
        prazo: new Date(agora.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        concluida: false,
      },
    ];

    it('gera até 3 blocos no modo padrão priorizando entrega <= 48h, treino e matéria', () => {
      const blocos = gerarBlocosDoDia({
        data: '2026-12-14',
        diaSemana: 1,
        modo: 'padrao',
        janela,
        treinos,
        materias,
        entregas,
        agora,
      });

      assert.equal(blocos.length, 3);
      assert.equal(blocos[0].tipo, 'entrega');
      assert.equal(blocos[0].titulo, 'Trabalho urgente');
      assert.equal(blocos[0].versao, 'completa');
      assert.equal(blocos[0].duracao_min, 45);
      assert.equal(blocos[0].inicio, '17:30');

      assert.equal(blocos[1].tipo, 'treino');
      assert.equal(blocos[1].titulo, 'Musculação');
      assert.equal(blocos[1].duracao_min, 50);
      assert.equal(blocos[1].inicio, '18:25'); // 17:30 + 45 + 10

      assert.equal(blocos[2].tipo, 'estudo');
      assert.equal(blocos[2].titulo, 'Estudar Física'); // prioridade 3, mais tempo sem estudar que Cálculo II
      assert.equal(blocos[2].inicio, '19:25'); // 18:25 + 50 + 10
    });

    it('limita a 2 blocos express no modo reduzido e 1 micro no modo sobrevivencia', () => {
      const reduzido = gerarBlocosDoDia({
        data: '2026-12-14',
        diaSemana: 1,
        modo: 'reduzido',
        janela,
        treinos,
        materias,
        entregas: [],
        agora,
      });
      assert.equal(reduzido.length, 2);
      assert.equal(reduzido[0].versao, 'express');
      assert.equal(reduzido[0].duracao_min, 20);
      assert.match(reduzido[0].titulo, /\(express\)/);
      assert.equal(reduzido[1].titulo, 'Revisão rápida: Física');

      const sobrevivencia = gerarBlocosDoDia({
        data: '2026-12-14',
        diaSemana: 1,
        modo: 'sobrevivencia',
        janela,
        treinos,
        materias,
        entregas: [],
        agora,
      });
      assert.equal(sobrevivencia.length, 1);
      assert.equal(sobrevivencia[0].versao, 'micro');
      assert.equal(sobrevivencia[0].duracao_min, 10);
      assert.match(sobrevivencia[0].titulo, /alongamento \/ micro/);
    });

    it('gera bloco leve de preparo quando há entrega entre 48h e 7 dias', () => {
      const blocos = gerarBlocosDoDia({
        data: '2026-12-14',
        diaSemana: 1,
        modo: 'padrao',
        janela,
        treinos,
        materias,
        entregas: [entregas[1]], // Prova distante (72h)
        agora,
      });

      assert.equal(blocos[0].tipo, 'entrega');
      assert.equal(blocos[0].titulo, 'Preparar: Prova distante');
      assert.equal(blocos[0].duracao_min, 20);
      assert.equal(blocos[0].versao, 'express');
    });
  });

  describe('formatadores de resumo', () => {
    it('formata janela de trabalho e resumo do modo', () => {
      assert.equal(formatarJanelaTrabalho(undefined), 'Dia sem expediente fixo');
      assert.equal(
        formatarJanelaTrabalho({
          id: 'j1',
          dia_semana: 1,
          inicio: '08:00',
          fim: '17:00',
          deslocamento_min: 30,
          dia_pesado: false,
        }),
        'Trabalho 08:00–17:00 (+30 min desloc.)'
      );
      assert.equal(resumoModo('padrao'), 'Plano completo do dia');
      assert.equal(resumoModo('reduzido'), 'Metas enxutas para preservar energia');
      assert.equal(resumoModo('sobrevivencia'), 'Mínimo viável para manter a constância');
    });
  });
});
