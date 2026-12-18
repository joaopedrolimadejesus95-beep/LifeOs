import { supabase, supabaseConfigurado } from '@/lib/supabase';
import { useRotina } from '@/stores/rotina';
import type { NivelEnergia } from '@/types/dominio';

export type AcaoChat =
  | {
      tipo: 'definir_trabalho';
      inicio: string;
      fim: string;
      deslocamento_min: number;
      dias_pesados: number[];
      resumo: string;
    }
  | {
      tipo: 'criar_treino';
      nome: string;
      duracao_completa: number;
      duracao_express: number;
      dias_semana: number[];
      resumo: string;
    }
  | {
      tipo: 'criar_materia';
      nome: string;
      prioridade: 1 | 2 | 3;
      resumo: string;
    }
  | {
      tipo: 'criar_entrega';
      titulo: string;
      dias_prazo: number;
      resumo: string;
    }
  | {
      tipo: 'reorganizar_dia';
      energia: NivelEnergia;
      fim_real?: string;
      resumo: string;
    }
  | {
      tipo: 'descanso_planejado';
      resumo: string;
    }
  | {
      tipo: 'salvar_preferencia';
      texto: string;
      resumo: string;
    };

export type RespostaAssistente = {
  respostaTexto: string;
  acoes: AcaoChat[];
  origem: 'gemini' | 'local';
};

function normalizarHora(h: string, m?: string): string {
  return `${String(Number(h) || 0).padStart(2, '0')}:${String(Number(m) || 0).padStart(2, '0')}`;
}

function extrairDiasSemana(texto: string): number[] {
  const mapa: [RegExp, number][] = [
    [/domingo|\bdom\b/i, 0],
    [/segunda|\bseg\b/i, 1],
    [/ter[cç]a|\bter\b/i, 2],
    [/quarta|\bqua\b/i, 3],
    [/quinta|\bqui\b/i, 4],
    [/sexta|\bsex\b/i, 5],
    [/s[áa]bado|\bsab\b/i, 6],
  ];
  return mapa.filter(([re]) => re.test(texto)).map(([, d]) => d);
}

/**
 * Interpretador local para funcionar offline e no modo demonstração.
 * Transforma linguagem natural em ações estruturadas que o usuário confirma antes de salvar.
 */
export function interpretarMensagemLocal(mensagem: string): RespostaAssistente {
  const texto = mensagem.trim();
  const lower = texto.toLowerCase();
  const acoes: AcaoChat[] = [];

  // 1. Trabalho (ex.: "trabalho das 8h às 17h", "levo 40 min", "terça e quinta pesados")
  const matchTrabalho = lower.match(
    /(?:trabalh\w*|expediente)[^0-9]*(\d{1,2})(?:h(\d{2})?|:(\d{2}))?\s*(?:às|as|a|-|ate|até)\s*(\d{1,2})(?:h(\d{2})?|:(\d{2}))?/
  );
  if (matchTrabalho) {
    const inicio = normalizarHora(matchTrabalho[1], matchTrabalho[2] ?? matchTrabalho[3]);
    const fim = normalizarHora(matchTrabalho[4], matchTrabalho[5] ?? matchTrabalho[6]);
    const matchDesl = lower.match(/(\d{1,3})\s*(?:min|minutos).*?(?:volta|tr[âa]nsito|casa|deslocamento)/) ||
      lower.match(/(?:volta|tr[âa]nsito|deslocamento)[^0-9]*(\d{1,3})\s*(?:min|minutos)/);
    const deslocamento_min = matchDesl ? Number(matchDesl[1]) : 30;

    // Dias pesados mencionados perto de "pesado" / "puxado" / "cansativo"
    const diasMencionados = extrairDiasSemana(texto);
    const dias_pesados =
      /(pesad|puxad|cansativ|morto)/i.test(lower) && diasMencionados.length > 0
        ? diasMencionados.filter((d) => d >= 1 && d <= 5)
        : [];

    acoes.push({
      tipo: 'definir_trabalho',
      inicio,
      fim,
      deslocamento_min,
      dias_pesados,
      resumo: `Trabalho Seg–Sex ${inicio}–${fim} (+${deslocamento_min} min volta)${
        dias_pesados.length > 0 ? ' com dias pesados marcados' : ''
      }`,
    });
  }

  // 2. Reorganizar dia por cansaço / atraso (ex.: "hoje saio às 19h30 e tô morto")
  const matchFimReal = lower.match(/(?:saio|sair|acabo|termino|atras\w*)[^0-9]*(\d{1,2})(?:h(\d{2})?|:(\d{2}))/);
  const cansado = /(morto|cansad|exausto|sem energia|esgotad|puxado|pesado)/i.test(lower);
  const energiaMedia = /(m[ée]dia|mais ou menos|ok|normal)/i.test(lower);
  const energiaAlta = /(animad|energia alta|dispost|bem demais|100%)/i.test(lower);

  if (!matchTrabalho && (matchFimReal || cansado || (/hoje/i.test(lower) && (energiaMedia || energiaAlta)))) {
    const energia: NivelEnergia = cansado ? 'baixa' : energiaMedia ? 'media' : 'alta';
    const fim_real = matchFimReal ? normalizarHora(matchFimReal[1], matchFimReal[2] ?? matchFimReal[3]) : undefined;
    acoes.push({
      tipo: 'reorganizar_dia',
      energia,
      fim_real,
      resumo: `Ajustar hoje para energia ${energia}${fim_real ? ` (saindo às ${fim_real})` : ''}`,
    });
  }

  // 3. Descanso planejado
  if (/(descansar|descanso|folga|day off)/i.test(lower) && /hoje/i.test(lower)) {
    acoes.push({
      tipo: 'descanso_planejado',
      resumo: 'Marcar hoje como Descanso Planejado (mantém a sequência)',
    });
  }

  // 4. Treino
  if (/(treino|treinar|academia|muscula[çc][ãa]o|corrida|correr|pilates|nata[çc][ãa]o)/i.test(lower)) {
    const matchFreq = lower.match(/(\d)\s*x/);
    const dias = extrairDiasSemana(texto);
    const dias_semana =
      dias.length > 0
        ? dias
        : matchFreq?.[1] === '4'
          ? [1, 2, 4, 5]
          : matchFreq?.[1] === '2'
            ? [2, 4]
            : [1, 3, 5];

    const nome = /corrida|correr/i.test(lower)
      ? 'Corrida'
      : /muscula/i.test(lower)
        ? 'Musculação'
        : 'Treino';
    acoes.push({
      tipo: 'criar_treino',
      nome,
      duracao_completa: 50,
      duracao_express: 20,
      dias_semana,
      resumo: `${nome} (50 min completo / 20 min express)`,
    });
  }

  // 5. Entrega / Prova
  const matchEntrega = texto.match(/(?:prova|trabalho|entrega|lista)\s+(?:de\s+)?([^,.!?]+)/i);
  if (matchEntrega && !(matchTrabalho && /^trabalho\b/i.test(matchEntrega[0]))) {
    const titulo = matchEntrega[0].trim();
    const dias_prazo = /amanh[ãa]/i.test(lower)
      ? 1
      : /hoje/i.test(lower)
        ? 0
        : (() => {
            const m = lower.match(/(\d+)\s*dias?/);
            return m ? Number(m[1]) : 3;
          })();
    acoes.push({
      tipo: 'criar_entrega',
      titulo,
      dias_prazo,
      resumo: `Entrega "${titulo}" para daqui a ${dias_prazo} dia(s)`,
    });
  }

  // 6. Matéria
  const matchMateria = texto.match(/(?:estudar|mat[ée]ria(?:s)?(?:\s+de)?)\s+([^,.!?]+)/i);
  if (matchMateria && !/para estudar|de estudar/i.test(lower)) {
    const bruto = matchMateria[1].replace(/\b(à noite|de manhã|tarde|nos dias livres)\b/gi, '').trim();
    if (bruto.length >= 2 && !/moodle|classroom/i.test(bruto)) {
      acoes.push({
        tipo: 'criar_materia',
        nome: bruto,
        prioridade: /urgent|important|dif[íi]cil|prioridade/i.test(lower) ? 3 : 2,
        resumo: `Adicionar matéria "${bruto}"`,
      });
    }
  }

  // 7. Preferência explícita
  if (/(nunca|sempre|prefiro|evit[eo])/i.test(lower) && acoes.length === 0) {
    acoes.push({
      tipo: 'salvar_preferencia',
      texto,
      resumo: `Lembrar preferência: "${texto}"`,
    });
  }

  if (acoes.length === 0) {
    return {
      respostaTexto:
        'Não consegui identificar uma alteração exata. Tente algo como:\n• "Trabalho das 8h às 17h, levo 40 min de volta"\n• "Quero treinar musculação 3x na semana"\n• "Estudar Cálculo II"\n• "Hoje saio às 19h30 e tô morto"',
      acoes: [],
      origem: 'local',
    };
  }

  return {
    respostaTexto: 'Entendi! Confira abaixo o que vou ajustar e toque em Confirmar para salvar:',
    acoes,
    origem: 'local',
  };
}

export async function enviarParaAssistente(mensagem: string): Promise<RespostaAssistente> {
  if (supabaseConfigurado) {
    const { data: sessaoData } = await supabase.auth.getSession();
    if (sessaoData.session) {
      try {
        const s = useRotina.getState();
        const { data, error } = await supabase.functions.invoke('chat-rotina', {
          body: {
            mensagem,
            contexto: {
              janelas: s.janelas,
              treinos: s.treinos,
              materias: s.materias,
              preferencias: s.preferencias,
              diaAtual: s.diaAtual,
            },
          },
        });
        if (!error && data && Array.isArray(data.acoes)) {
          return {
            respostaTexto: data.respostaTexto || 'Confira as mudanças sugeridas:',
            acoes: data.acoes,
            origem: 'gemini',
          };
        }
      } catch {
        // Cai para o interpretador local se a Edge Function ainda não estiver publicada
      }
    }
  }

  return interpretarMensagemLocal(mensagem);
}

/** Aplica um lote de ações confirmadas pelo usuário na store da rotina */
export function aplicarAcoesChat(acoes: AcaoChat[]) {
  const s = useRotina.getState();
  for (const acao of acoes) {
    switch (acao.tipo) {
      case 'definir_trabalho':
        s.aplicarHorarioPadraoSemana(
          acao.inicio,
          acao.fim,
          acao.deslocamento_min,
          acao.dias_pesados
        );
        break;
      case 'criar_treino':
        s.adicionarTreino({
          nome: acao.nome,
          duracao_completa: acao.duracao_completa,
          duracao_express: acao.duracao_express,
          dias_semana: acao.dias_semana,
        });
        break;
      case 'criar_materia':
        s.adicionarMateria({ nome: acao.nome, prioridade: acao.prioridade });
        break;
      case 'criar_entrega': {
        const prazo = new Date(Date.now() + acao.dias_prazo * 24 * 60 * 60 * 1000).toISOString();
        s.adicionarEntrega({ titulo: acao.titulo, prazo, concluida: false });
        break;
      }
      case 'reorganizar_dia':
        if (acao.fim_real) s.registrarFimExpediente(acao.energia, acao.fim_real);
        else s.recalcularDiaHoje({ energia: acao.energia });
        break;
      case 'descanso_planejado':
        s.ativarDescansoPlanejado();
        break;
      case 'salvar_preferencia':
        s.adicionarPreferencia(acao.texto);
        break;
    }
  }
}
