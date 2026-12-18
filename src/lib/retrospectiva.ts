import { calcularNivel, calcularSequencia, type EventoXpLocal } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import type { Entrega } from '@/types/dominio';

export type PeriodoRetrospectiva = 'semana' | 'mes' | 'tudo';

export type DadosRetrospectiva = {
  periodo: PeriodoRetrospectiva;
  rotuloPeriodo: string;
  sequenciaDias: number;
  diasAtivos: number;
  acoesConcluidas: number;
  diasModoAdaptado: number;
  entregasConcluidas: number;
  xpTotal: number;
  focoXp: number;
  corpoXp: number;
  consistenciaXp: number;
  nivelGeral: number;
  fraseDestaque: string;
};

function filtrarPorPeriodo(
  eventos: EventoXpLocal[],
  periodo: PeriodoRetrospectiva,
  hoje: Date
): EventoXpLocal[] {
  if (periodo === 'tudo') return eventos;
  const diasJanela = periodo === 'semana' ? 7 : 30;
  const limite = new Date(hoje);
  limite.setDate(limite.getDate() - (diasJanela - 1));
  const limiteISO = dataLocalISO(limite);
  return eventos.filter((e) => e.data >= limiteISO);
}

function escolherFrase(dados: {
  diasAtivos: number;
  diasModoAdaptado: number;
  corpoXp: number;
  focoXp: number;
}): string {
  if (dados.diasAtivos === 0) return 'Todo grande ritmo começa no primeiro bloco.';
  if (dados.diasModoAdaptado >= 2) return 'Constância mesmo nos dias pesados.';
  if (dados.corpoXp > 0 && dados.focoXp > 0) return 'Trabalho, treino e estudo no mesmo ritmo.';
  if (dados.corpoXp > 0) return 'Corpo em movimento, mente em dia.';
  return 'Um bloco de cada vez, sem culpa.';
}

export function gerarDadosRetrospectiva(params: {
  eventosXp: EventoXpLocal[];
  entregas: Entrega[];
  periodo: PeriodoRetrospectiva;
  hoje?: Date;
}): DadosRetrospectiva {
  const hoje = params.hoje ?? new Date();
  const hojeISO = dataLocalISO(hoje);
  const filtrados = filtrarPorPeriodo(params.eventosXp, params.periodo, hoje);

  let focoXp = 0;
  let corpoXp = 0;
  let consistenciaXp = 0;
  const datasAtivas = new Set<string>();
  const datasAdaptadas = new Set<string>();

  for (const ev of filtrados) {
    datasAtivas.add(ev.data);
    if (ev.barra === 'foco') focoXp += ev.pontos;
    else if (ev.barra === 'corpo') corpoXp += ev.pontos;
    else consistenciaXp += ev.pontos;

    if (ev.selo === 'nao_faltou_cansado' || ev.selo === 'descanso_consciente') {
      datasAdaptadas.add(ev.data);
    }
  }

  const xpTotal = focoXp + corpoXp + consistenciaXp;
  const sequenciaDias = calcularSequencia(params.eventosXp, hojeISO);
  const entregasConcluidas = params.entregas.filter((e) => e.concluida).length;
  // Cada bloco concluído gera 2 eventos (barra principal + consistência), exceto descanso/entrega (1)
  const acoesConcluidas = filtrados.filter((e) => e.barra !== 'consistencia' || e.selo === 'descanso_consciente').length;

  const rotuloPeriodo =
    params.periodo === 'semana'
      ? 'ÚLTIMOS 7 DIAS'
      : params.periodo === 'mes'
        ? 'ÚLTIMOS 30 DIAS'
        : 'JORNADA COMPLETA';

  return {
    periodo: params.periodo,
    rotuloPeriodo,
    sequenciaDias,
    diasAtivos: datasAtivas.size,
    acoesConcluidas,
    diasModoAdaptado: datasAdaptadas.size,
    entregasConcluidas,
    xpTotal,
    focoXp,
    corpoXp,
    consistenciaXp,
    nivelGeral: calcularNivel(xpTotal).nivel,
    fraseDestaque: escolherFrase({
      diasAtivos: datasAtivas.size,
      diasModoAdaptado: datasAdaptadas.size,
      corpoXp,
      focoXp,
    }),
  };
}
