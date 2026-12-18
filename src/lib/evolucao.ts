import type { BarraXp, Bloco } from '@/types/dominio';

export type EventoXpLocal = {
  id: string;
  data: string; // YYYY-MM-DD
  barra: BarraXp;
  pontos: number;
  motivo: string;
  selo?: string;
  duracaoMin?: number;
  categoria?: Bloco['tipo'];
  blocoId?: string;
  criadoEm: string;
};

export type Selo = {
  id: string;
  icone:
    | 'sparkles-outline'
    | 'shield-checkmark-outline'
    | 'leaf-outline'
    | 'flame-outline'
    | 'trophy-outline';
  emoji: string;
  titulo: string;
  descricao: string;
  conquistado: boolean;
};

const PONTOS_POR_NIVEL = 50;

export function calcularNivel(pontos: number): {
  nivel: number;
  progressoPct: number;
  noNivel: number;
  paraProximo: number;
} {
  const nivel = Math.floor(pontos / PONTOS_POR_NIVEL) + 1;
  const noNivel = pontos % PONTOS_POR_NIVEL;
  return {
    nivel,
    progressoPct: Math.min(100, Math.round((noNivel / PONTOS_POR_NIVEL) * 100)),
    noNivel,
    paraProximo: PONTOS_POR_NIVEL - noNivel,
  };
}

export function somarBarras(eventos: EventoXpLocal[]): Record<BarraXp, number> {
  return eventos.reduce(
    (acc, ev) => {
      acc[ev.barra] += ev.pontos;
      return acc;
    },
    { foco: 0, corpo: 0, consistencia: 0 }
  );
}

/**
 * Calcula a sequência de dias ativos.
 * Se hoje ainda não teve ação, mantém a sequência contando a partir de ontem
 * para não desmotivar logo de manhã.
 */
export function calcularSequencia(eventos: EventoXpLocal[], hojeISO: string): number {
  const datas = new Set(eventos.map((e) => e.data));
  if (datas.size === 0) return 0;

  let cursor: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(hojeISO)) {
    const [ano, mes, dia] = hojeISO.split('-').map(Number);
    cursor = new Date(ano, mes - 1, dia);
  } else {
    const agora = new Date();
    cursor = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  }

  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  if (!datas.has(iso(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!datas.has(iso(cursor))) return 0;
  }

  let seq = 0;
  while (datas.has(iso(cursor))) {
    seq += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return seq;
}

export function gerarEventosParaBloco(bloco: Bloco, data: string): Omit<EventoXpLocal, 'id' | 'criadoEm'>[] {
  if (bloco.tipo === 'descanso') {
    return [
      {
        data,
        barra: 'consistencia',
        pontos: 5,
        motivo: 'Descanso planejado',
        selo: 'descanso_consciente',
      },
    ];
  }

  const barraPrincipal: BarraXp = bloco.tipo === 'treino' ? 'corpo' : 'foco';
  const pontosPrincipal =
    bloco.versao === 'completa' ? 10 : bloco.versao === 'express' ? 8 : 4;
  const pontosConsistencia =
    bloco.versao === 'completa' ? 3 : bloco.versao === 'express' ? 4 : 5;
  const selo = bloco.versao !== 'completa' ? 'nao_faltou_cansado' : undefined;

  return [
    {
      data,
      barra: barraPrincipal,
      pontos: pontosPrincipal,
      motivo: bloco.titulo,
      selo,
      duracaoMin: bloco.duracao_min,
      categoria: bloco.tipo,
    },
    {
      data,
      barra: 'consistencia',
      pontos: pontosConsistencia,
      motivo: `Constância (${bloco.versao})`,
      selo,
    },
  ];
}

export function listarSelos(eventos: EventoXpLocal[], sequencia: number): Selo[] {
  const selosEventos = new Set(eventos.map((e) => e.selo).filter(Boolean));
  return [
    {
      id: 'primeiro_passo',
      icone: 'sparkles-outline',
      emoji: '🌱',
      titulo: 'Primeiro passo',
      descricao: 'Concluiu sua primeira ação no LifeOs',
      conquistado: eventos.length > 0,
    },
    {
      id: 'nao_faltou_cansado',
      icone: 'shield-checkmark-outline',
      emoji: '🛡️',
      titulo: 'Constância adaptada',
      descricao: 'Completou um bloco express ou micro-passo de 5 min',
      conquistado: selosEventos.has('nao_faltou_cansado'),
    },
    {
      id: 'descanso_consciente',
      icone: 'leaf-outline',
      emoji: '🌿',
      titulo: 'Descanso consciente',
      descricao: 'Usou o Descanso Planejado sem culpa',
      conquistado: selosEventos.has('descanso_consciente'),
    },
    {
      id: 'sequencia_3',
      icone: 'flame-outline',
      emoji: '🔥',
      titulo: '3 dias no ritmo',
      descricao: 'Manteve 3 dias seguidos de constância',
      conquistado: sequencia >= 3,
    },
    {
      id: 'sequencia_7',
      icone: 'trophy-outline',
      emoji: '🏆',
      titulo: 'Semana invicta',
      descricao: '7 dias seguidos mantendo a rotina viva',
      conquistado: sequencia >= 7,
    },
  ];
}
