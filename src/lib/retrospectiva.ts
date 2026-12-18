import { calcularNivel, calcularSequencia, type EventoXpLocal } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import type { Entrega } from '@/types/dominio';

export type PeriodoRetrospectiva = 'semana' | 'mes' | 'tudo';

export type DadosRetrospectiva = {
  periodo: PeriodoRetrospectiva;
  rotuloPeriodo: string;
  tituloArquetipo: string;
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

function escolherNarrativa(dados: {
  sequenciaDias: number;
  diasAtivos: number;
  diasModoAdaptado: number;
  corpoXp: number;
  focoXp: number;
}): { tituloArquetipo: string; fraseDestaque: string } {
  if (dados.diasAtivos === 0) {
    return {
      tituloArquetipo: 'NOVO COMEÇO',
      fraseDestaque: 'Sem pressão: o primeiro passo de hoje já muda sua semana.',
    };
  }
  if (dados.sequenciaDias >= 7) {
    return {
      tituloArquetipo: 'INVICTO',
      fraseDestaque: 'Constância rara: você manteve o ritmo mesmo com a rotina cheia.',
    };
  }
  if (dados.diasModoAdaptado >= 2) {
    return {
      tituloArquetipo: 'INABALÁVEL',
      fraseDestaque: 'Mesmo nos dias mais cansativos, você adaptou e não desistiu.',
    };
  }
  if (dados.corpoXp > 0 && dados.focoXp > 0) {
    return {
      tituloArquetipo: 'CORPO & MENTE',
      fraseDestaque: 'Trabalho, treino e estudos avançando no mesmo ritmo.',
    };
  }
  if (dados.corpoXp > 0) {
    return {
      tituloArquetipo: 'EM MOVIMENTO',
      fraseDestaque: 'Disciplina no corpo que dá energia para o resto do dia.',
    };
  }
  return {
    tituloArquetipo: 'NO RITMO',
    fraseDestaque: 'Cada bloco concluído constrói sua melhor versão.',
  };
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
  const acoesConcluidas = filtrados.filter(
    (e) => e.barra !== 'consistencia' || e.selo === 'descanso_consciente'
  ).length;

  const rotuloPeriodo =
    params.periodo === 'semana'
      ? 'ÚLTIMOS 7 DIAS'
      : params.periodo === 'mes'
        ? 'ÚLTIMOS 30 DIAS'
        : 'JORNADA COMPLETA';

  const narrativa = escolherNarrativa({
    sequenciaDias,
    diasAtivos: datasAtivas.size,
    diasModoAdaptado: datasAdaptadas.size,
    corpoXp,
    focoXp,
  });

  return {
    periodo: params.periodo,
    rotuloPeriodo,
    tituloArquetipo: narrativa.tituloArquetipo,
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
    fraseDestaque: narrativa.fraseDestaque,
  };
}
