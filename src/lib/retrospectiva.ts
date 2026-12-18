import { calcularSequencia, type EventoXpLocal } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import type { Entrega } from '@/types/dominio';

export type PeriodoRetrospectiva = 'semana' | 'mes' | 'tudo';

export type DadosRetrospectiva = {
  periodo: PeriodoRetrospectiva;
  rotuloPeriodo: string;
  vibeTitulo: string;
  fraseDestaque: string;
  tempoFormatado: string;
  totalMinutos: number;
  sequenciaDias: number;
  diasAtivos: number;
  treinosFeitos: number;
  estudosFeitos: number;
  diasModoAdaptado: number;
  entregasConcluidas: number;
  destaquePrincipal: string;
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

export function formatarMinutos(totalMin: number): string {
  const total = Math.round(totalMin);
  if (total <= 0) return '0 min';
  const horas = Math.floor(total / 60);
  const mins = total % 60;
  if (horas === 0) return `${mins} min`;
  if (mins === 0) return `${horas}h`;
  return `${horas}h ${String(mins).padStart(2, '0')}m`;
}

function estimarMinutosEvento(ev: EventoXpLocal): number {
  if (typeof ev.duracaoMin === 'number' && ev.duracaoMin > 0) return ev.duracaoMin;
  if (ev.pontos >= 10) return 45;
  if (ev.pontos >= 8) return 20;
  return 5;
}

function escolherVibe(dados: {
  diasAtivos: number;
  diasModoAdaptado: number;
  treinosFeitos: number;
  estudosFeitos: number;
  sequenciaDias: number;
}): { vibeTitulo: string; fraseDestaque: string } {
  if (dados.diasAtivos === 0) {
    return {
      vibeTitulo: 'Primeiro Capítulo',
      fraseDestaque: 'Sua rotina do seu jeito começa no primeiro bloco.',
    };
  }
  if (dados.sequenciaDias >= 7) {
    return {
      vibeTitulo: 'Ritmo Próprio',
      fraseDestaque: 'Uma semana inteira aparecendo por você, até nos dias cheios.',
    };
  }
  if (dados.diasModoAdaptado >= 2) {
    return {
      vibeTitulo: 'Sem Quebrar a Corrente',
      fraseDestaque: 'Você adaptou nos dias cansados em vez de desistir.',
    };
  }
  if (dados.treinosFeitos > 0 && dados.estudosFeitos > 0) {
    return {
      vibeTitulo: 'Mente & Corpo',
      fraseDestaque: 'Estudos, treino e trabalho cabendo na mesma semana.',
    };
  }
  if (dados.treinosFeitos > 0) {
    return {
      vibeTitulo: 'Energia em Dia',
      fraseDestaque: 'Movimento constante mesmo fora da rotina ideal.',
    };
  }
  return {
    vibeTitulo: 'Foco Silencioso',
    fraseDestaque: 'Construindo constância um bloco por vez.',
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

  const datasAtivas = new Set<string>();
  const datasAdaptadas = new Set<string>();
  const contagemTitulos = new Map<string, number>();

  let totalMinutos = 0;
  let treinosFeitos = 0;
  let estudosFeitos = 0;

  for (const ev of filtrados) {
    datasAtivas.add(ev.data);
    if (ev.selo === 'nao_faltou_cansado' || ev.selo === 'descanso_consciente') {
      datasAdaptadas.add(ev.data);
    }

    // Conta apenas eventos principais (exclui evento auxiliar de consistência e baixa avulsa de entrega)
    if (ev.barra === 'consistencia') continue;
    if (ev.categoria === 'entrega' && (ev.duracaoMin ?? 0) === 0) continue;

    totalMinutos += estimarMinutosEvento(ev);

    const ehTreino =
      ev.categoria === 'treino' || ev.barra === 'corpo';
    if (ehTreino) treinosFeitos += 1;
    else estudosFeitos += 1;

    const nomeLimpo = ev.motivo
      .replace(/^Micro-passo:\s*/i, '')
      .replace(/^Revisão rápida:\s*/i, '')
      .replace(/^Micro-leitura:\s*/i, '')
      .replace(/^Estudar\s+/i, '')
      .replace(/\s*\(express\)$/i, '')
      .replace(/\s*\(alongamento \/ micro\)$/i, '')
      .trim();
    if (nomeLimpo) {
      contagemTitulos.set(nomeLimpo, (contagemTitulos.get(nomeLimpo) ?? 0) + 1);
    }
  }

  let destaquePrincipal = 'Rotina equilibrada';
  let maiorFreq = 0;
  for (const [titulo, freq] of contagemTitulos.entries()) {
    if (freq > maiorFreq) {
      maiorFreq = freq;
      destaquePrincipal = titulo;
    }
  }

  const sequenciaDias = calcularSequencia(params.eventosXp, hojeISO);
  const entregasConcluidas = params.entregas.filter((e) => e.concluida).length;
  const rotuloPeriodo =
    params.periodo === 'semana'
      ? 'RESUMO DA SEMANA'
      : params.periodo === 'mes'
        ? 'RESUMO DO MÊS'
        : 'SUA RETROSPECTIVA';

  const { vibeTitulo, fraseDestaque } = escolherVibe({
    diasAtivos: datasAtivas.size,
    diasModoAdaptado: datasAdaptadas.size,
    treinosFeitos,
    estudosFeitos,
    sequenciaDias,
  });

  return {
    periodo: params.periodo,
    rotuloPeriodo,
    vibeTitulo,
    fraseDestaque,
    tempoFormatado: formatarMinutos(totalMinutos),
    totalMinutos,
    sequenciaDias,
    diasAtivos: datasAtivas.size,
    treinosFeitos,
    estudosFeitos,
    diasModoAdaptado: datasAdaptadas.size,
    entregasConcluidas,
    destaquePrincipal,
  };
}
