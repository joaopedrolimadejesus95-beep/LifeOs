import type {
  Bloco,
  Entrega,
  JanelaTrabalho,
  Materia,
  ModoDia,
  NivelEnergia,
  Treino,
  VersaoBloco,
} from '@/types/dominio';

const FIM_DO_DIA_MIN = 22 * 60 + 30; // 22:30

export function dataLocalISO(data = new Date()): string {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function minutosDeHora(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function horaDeMinutos(min: number): string {
  const limitado = Math.max(0, Math.min(23 * 60 + 59, Math.round(min)));
  const h = String(Math.floor(limitado / 60)).padStart(2, '0');
  const m = String(limitado % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Calcula quantos minutos livres restam após trabalho + deslocamento.
 * Se não houver janela de trabalho no dia (ex.: fim de semana), considera a partir das 09:00.
 */
export function calcularJanelaLivre(params: {
  janela?: JanelaTrabalho;
  fimReal?: string | null;
  agora?: Date;
}): { inicioLivreMin: number; janelaLivreMin: number } {
  const { janela, fimReal, agora } = params;
  const agoraMin = agora ? agora.getHours() * 60 + agora.getMinutes() : undefined;

  let baseInicio = 9 * 60;
  if (janela) {
    const fimTrabalho = fimReal ? minutosDeHora(fimReal) : minutosDeHora(janela.fim);
    baseInicio = fimTrabalho + (janela.deslocamento_min || 0);
  }

  const inicioLivreMin = agoraMin !== undefined ? Math.max(baseInicio, agoraMin) : baseInicio;
  const janelaLivreMin = Math.max(0, FIM_DO_DIA_MIN - inicioLivreMin);
  return { inicioLivreMin, janelaLivreMin };
}

/**
 * Regras do MVP para definir o Modo do Dia:
 * - Energia baixa OU < 1h livre -> Sobrevivência
 * - Energia média OU 1h..2h livres OU dia marcado como pesado -> Reduzido
 * - Energia alta (ou não informada ainda) com >= 2h livres -> Padrão
 */
export function definirModoDia(
  energia: NivelEnergia | null | undefined,
  janelaLivreMin: number,
  diaPesado: boolean
): ModoDia {
  if (energia === 'baixa' || janelaLivreMin < 60) return 'sobrevivencia';
  if (energia === 'media' || janelaLivreMin < 120 || diaPesado) return 'reduzido';
  return 'padrao';
}

function versaoDoModo(modo: ModoDia): VersaoBloco {
  if (modo === 'padrao') return 'completa';
  if (modo === 'reduzido') return 'express';
  return 'micro';
}

function idLocal(prefixo: string): string {
  return `${prefixo}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Gera até 3 blocos priorizando:
 * 1. Entregas com prazo <= 48h
 * 2. Treino agendado para o dia da semana
 * 3. Matérias por prioridade e tempo sem estudar
 */
export function gerarBlocosDoDia(params: {
  data: string;
  diaSemana: number;
  modo: ModoDia;
  janela?: JanelaTrabalho;
  fimReal?: string | null;
  treinos: Treino[];
  materias: Materia[];
  entregas: Entrega[];
  agora?: Date;
}): Bloco[] {
  const { data, diaSemana, modo, janela, fimReal, treinos, materias, entregas, agora } = params;
  const { inicioLivreMin } = calcularJanelaLivre({ janela, fimReal, agora });
  const versao = versaoDoModo(modo);
  const limiteBlocos = modo === 'padrao' ? 3 : modo === 'reduzido' ? 2 : 1;

  const candidatos: Omit<Bloco, 'inicio'>[] = [];
  const agoraMs = (agora ?? new Date()).getTime();
  const limite48h = agoraMs + 48 * 60 * 60 * 1000;
  const limite7d = agoraMs + 7 * 24 * 60 * 60 * 1000;

  // 1. Entregas urgentes (<= 48h) ou preparo leve pré-prazo (48h .. 7 dias)
  const pendentesComPrazo = entregas
    .filter((e) => !e.concluida && e.prazo && !Number.isNaN(new Date(e.prazo).getTime()))
    .sort((a, b) => new Date(a.prazo!).getTime() - new Date(b.prazo!).getTime());

  const entregaUrgente = pendentesComPrazo.find(
    (e) => new Date(e.prazo!).getTime() <= limite48h
  );
  const entregaProxima = !entregaUrgente
    ? pendentesComPrazo.find((e) => new Date(e.prazo!).getTime() <= limite7d)
    : undefined;

  if (entregaUrgente) {
    const duracao = modo === 'padrao' ? 45 : modo === 'reduzido' ? 25 : 15;
    candidatos.push({
      id: idLocal('bloco'),
      tipo: 'entrega',
      versao,
      titulo: entregaUrgente.titulo,
      duracao_min: duracao,
      status: 'pendente',
      nota: null,
      entrega_id: entregaUrgente.id,
    });
  } else if (entregaProxima) {
    const duracao = modo === 'padrao' ? 20 : modo === 'reduzido' ? 15 : 10;
    candidatos.push({
      id: idLocal('bloco'),
      tipo: 'entrega',
      versao: modo === 'padrao' ? 'express' : versao,
      titulo: `Preparar: ${entregaProxima.titulo}`,
      duracao_min: duracao,
      status: 'pendente',
      nota: null,
      entrega_id: entregaProxima.id,
    });
  }

  // 2. Treino do dia
  const treinoDoDia = treinos.find((t) => t.dias_semana.includes(diaSemana));
  if (treinoDoDia && candidatos.length < limiteBlocos) {
    const duracao =
      modo === 'padrao'
        ? treinoDoDia.duracao_completa
        : modo === 'reduzido'
          ? treinoDoDia.duracao_express
          : 10;
    candidatos.push({
      id: idLocal('bloco'),
      tipo: 'treino',
      versao,
      titulo:
        modo === 'sobrevivencia'
          ? `${treinoDoDia.nome} (alongamento / micro)`
          : modo === 'reduzido'
            ? `${treinoDoDia.nome} (express)`
            : treinoDoDia.nome,
      duracao_min: duracao,
      status: 'pendente',
      nota: null,
      treino_id: treinoDoDia.id,
    });
  }

  // 3. Matérias ordenadas por prioridade (3 > 2 > 1) e há mais tempo sem estudar
  const materiasOrdenadas = [...materias].sort((a, b) => {
    if (b.prioridade !== a.prioridade) return b.prioridade - a.prioridade;
    return (a.ultimo_estudo ?? '0000-00-00').localeCompare(b.ultimo_estudo ?? '0000-00-00');
  });

  for (const materia of materiasOrdenadas) {
    if (candidatos.length >= limiteBlocos) break;
    const duracao = modo === 'padrao' ? 45 : modo === 'reduzido' ? 25 : 10;
    candidatos.push({
      id: idLocal('bloco'),
      tipo: 'estudo',
      versao,
      titulo:
        modo === 'padrao'
          ? `Estudar ${materia.nome}`
          : modo === 'reduzido'
            ? `Revisão rápida: ${materia.nome}`
            : `Micro-leitura: ${materia.nome}`,
      duracao_min: duracao,
      status: 'pendente',
      nota: null,
      materia_id: materia.id,
    });
  }

  // Distribui horários sequenciais a partir da janela livre (sem retroceder antes de inicioLivreMin)
  let cursorMin = inicioLivreMin;
  return candidatos.slice(0, limiteBlocos).map((b) => {
    const inicio = cursorMin <= FIM_DO_DIA_MIN ? horaDeMinutos(cursorMin) : null;
    cursorMin += b.duracao_min + 10;
    return { ...b, inicio };
  });
}

export function formatarJanelaTrabalho(janela?: JanelaTrabalho): string {
  if (!janela) return 'Dia sem expediente fixo';
  const extra = janela.deslocamento_min > 0 ? ` (+${janela.deslocamento_min} min desloc.)` : '';
  return `Trabalho ${janela.inicio}–${janela.fim}${extra}`;
}

export function resumoModo(modo: ModoDia): string {
  if (modo === 'padrao') return 'Plano completo do dia';
  if (modo === 'reduzido') return 'Metas enxutas para preservar energia';
  return 'Mínimo viável para manter a constância';
}
