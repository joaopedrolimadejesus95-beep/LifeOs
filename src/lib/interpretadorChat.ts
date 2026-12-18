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
      tipo: 'dia_caotico';
      resumo: string;
    }
  | {
      tipo: 'descanso_planejado';
      resumo: string;
    }
  | {
      tipo: 'remover_materia';
      id: string;
      nome: string;
      resumo: string;
    }
  | {
      tipo: 'remover_treino';
      id: string;
      nome: string;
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

function extrairDeslocamentoMin(lower: string): number {
  if (/meia\s+hora.*?(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i.test(lower)) return 30;
  const matchHoras = lower.match(/(\d+)\s*h(?:ora)?s?\s*(?:de\s+)?(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i);
  if (matchHoras) return Number(matchHoras[1]) * 60;

  const matchMin =
    lower.match(/(\d{1,3})\s*(?:min|minutos).*?(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i) ||
    lower.match(/(?:volta|tr[âa]nsito|deslocamento|[ôo]nibus)[^0-9]*(\d{1,3})\s*(?:min|minutos)/i);
  return matchMin ? Number(matchMin[1]) : 30;
}

function separarListaNomes(bruto: string): string[] {
  const limpo = bruto
    .replace(/\b(à noite|de manhã|à tarde|de tarde|nos dias livres|todos os dias)\b/gi, '')
    .trim();
  return limpo
    .split(/\s*,\s*|\s+e\s+/i)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2 && !/^(moodle|classroom)$/i.test(item));
}

function responderConsultaHoje(): string {
  const { diaAtual, treinos, materias } = useRotina.getState();
  if (!diaAtual || diaAtual.blocos.length === 0) {
    if (treinos.length === 0 && materias.length === 0) {
      return 'Sua rotina ainda está vazia! Me conte seu horário de trabalho, treinos ou matérias para eu montar seu dia.';
    }
    return 'Você não tem blocos pendentes para hoje. Quer adicionar um treino ou matéria?';
  }
  const lista = diaAtual.blocos
    .map((b) => `• ${b.inicio ? `${b.inicio} — ` : ''}${b.titulo} (${b.duracao_min} min) [${b.status}]`)
    .join('\n');
  return `Hoje você está no modo **${diaAtual.modo}**${
    diaAtual.energia ? ` (energia ${diaAtual.energia})` : ''
  }:\n${lista}`;
}

/**
 * Interpretador local para funcionar offline e no modo demonstração.
 * Transforma linguagem natural em ações estruturadas que o usuário confirma antes de salvar.
 */
export function interpretarMensagemLocal(mensagem: string): RespostaAssistente {
  const texto = mensagem.trim();
  const lower = texto.toLowerCase();
  const acoes: AcaoChat[] = [];

  // 0. Consulta sobre o dia atual
  if (/(o que tenho hoje|como est[áa] meu dia|qual meu modo|resumo de hoje)/i.test(lower)) {
    return {
      respostaTexto: responderConsultaHoje(),
      acoes: [],
      origem: 'local',
    };
  }

  // 1. Remoção explícita de matéria ou treino
  const matchRemMateria = texto.match(/(?:remover|apagar|excluir|tirar)\s+mat[ée]ria\s+([^,.!?]+)/i);
  if (matchRemMateria) {
    const alvoNome = matchRemMateria[1].trim().toLowerCase();
    const encontrada = useRotina
      .getState()
      .materias.find((m) => m.nome.toLowerCase().includes(alvoNome));
    if (encontrada) {
      acoes.push({
        tipo: 'remover_materia',
        id: encontrada.id,
        nome: encontrada.nome,
        resumo: `Remover matéria "${encontrada.nome}"`,
      });
    } else {
      return {
        respostaTexto: `Não encontrei nenhuma matéria parecida com "${matchRemMateria[1].trim()}".`,
        acoes: [],
        origem: 'local',
      };
    }
  }

  const matchRemTreino = texto.match(/(?:remover|apagar|excluir|tirar)\s+treino\s+([^,.!?]+)/i);
  if (matchRemTreino) {
    const alvoNome = matchRemTreino[1].trim().toLowerCase();
    const encontrado = useRotina
      .getState()
      .treinos.find((t) => t.nome.toLowerCase().includes(alvoNome));
    if (encontrado) {
      acoes.push({
        tipo: 'remover_treino',
        id: encontrado.id,
        nome: encontrado.nome,
        resumo: `Remover treino "${encontrado.nome}"`,
      });
    } else {
      return {
        respostaTexto: `Não encontrei nenhum treino parecido com "${matchRemTreino[1].trim()}".`,
        acoes: [],
        origem: 'local',
      };
    }
  }

  // 2. Trabalho (ex.: "trabalho das 8h às 17h", "levo 40 min", "terça e quinta pesados")
  const matchTrabalho = lower.match(
    /(?:trabalh\w*|expediente)[^0-9]*(\d{1,2})(?:h(\d{2})?|:(\d{2}))?\s*(?:às|as|a|-|ate|até)\s*(\d{1,2})(?:h(\d{2})?|:(\d{2}))?/
  );
  if (matchTrabalho) {
    const inicio = normalizarHora(matchTrabalho[1], matchTrabalho[2] ?? matchTrabalho[3]);
    const fim = normalizarHora(matchTrabalho[4], matchTrabalho[5] ?? matchTrabalho[6]);
    const deslocamento_min = extrairDeslocamentoMin(lower);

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

  // 3. Dia caótico
  if (/(dia ca[óo]tico|deu tudo errado|n[ãa]o vai dar hoje|s[óo] um micro)/i.test(lower)) {
    acoes.push({
      tipo: 'dia_caotico',
      resumo: 'Ativar Modo Dia Caótico (reduzir hoje para 1 micro-passo de até 10 min)',
    });
  } else {
    // 4. Reorganizar dia por cansaço / atraso (ex.: "hoje saio às 19h30 e tô morto")
    const matchFimReal = lower.match(
      /(?:saio|sair|acabo|termino|atras\w*)[^0-9]*(\d{1,2})(?:h(\d{2})?|:(\d{2}))/
    );
    const cansado = /(morto|cansad|exausto|sem energia|esgotad|puxado|pesado)/i.test(lower);
    const energiaMedia = /(m[ée]dia|mais ou menos|ok|normal)/i.test(lower);
    const energiaAlta = /(animad|energia alta|dispost|bem demais|100%)/i.test(lower);

    if (
      !matchTrabalho &&
      (matchFimReal || cansado || (/hoje/i.test(lower) && (energiaMedia || energiaAlta)))
    ) {
      const energia: NivelEnergia = cansado ? 'baixa' : energiaMedia ? 'media' : 'alta';
      const fim_real = matchFimReal
        ? normalizarHora(matchFimReal[1], matchFimReal[2] ?? matchFimReal[3])
        : undefined;
      acoes.push({
        tipo: 'reorganizar_dia',
        energia,
        fim_real,
        resumo: `Ajustar hoje para energia ${energia}${fim_real ? ` (saindo às ${fim_real})` : ''}`,
      });
    }
  }

  // 5. Descanso planejado
  if (/(descansar|descanso|folga|day off)/i.test(lower) && /hoje/i.test(lower)) {
    acoes.push({
      tipo: 'descanso_planejado',
      resumo: 'Marcar hoje como Descanso Planejado (mantém a sequência)',
    });
  }

  // 6. Treino (se não for comando de remoção)
  if (
    !matchRemTreino &&
    /(treino|treinar|academia|muscula[çc][ãa]o|corrida|correr|pilates|nata[çc][ãa]o|caminhada)/i.test(
      lower
    )
  ) {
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

    const matchDurMin = lower.match(/(\d{2,3})\s*(?:min|minutos)/);
    const matchDurHora = lower.match(/(\d)\s*h(?:ora)?\b/);
    const duracao_completa = matchDurMin
      ? Math.max(15, Number(matchDurMin[1]))
      : matchDurHora
        ? Number(matchDurHora[1]) * 60
        : 50;
    const duracao_express = Math.max(10, Math.round(duracao_completa * 0.4));

    const nome = /corrida|correr/i.test(lower)
      ? 'Corrida'
      : /muscula/i.test(lower)
        ? 'Musculação'
        : /pilates/i.test(lower)
          ? 'Pilates'
          : /nata/i.test(lower)
            ? 'Natação'
            : /caminhada/i.test(lower)
              ? 'Caminhada'
              : 'Treino';
    acoes.push({
      tipo: 'criar_treino',
      nome,
      duracao_completa,
      duracao_express,
      dias_semana,
      resumo: `${nome} (${duracao_completa} min completo / ${duracao_express} min express)`,
    });
  }

  // 7. Entrega / Prova (evita capturar "Trabalho das 8h às 17h" como entrega)
  const matchEntrega = !matchTrabalho
    ? texto.match(/(?:prova|trabalho|entrega|lista)\s+(?:de\s+)?([^,.!?]+)/i)
    : null;
  if (matchEntrega) {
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

  // 8. Matérias (suporta múltiplas separadas por vírgula ou "e", se não for remoção)
  const matchMateria = texto.match(/(?:estudar|mat[ée]ria(?:s)?(?:\s+de)?)\s+([^.!?]+)/i);
  if (!matchRemMateria && matchMateria && !/para estudar|de estudar/i.test(lower)) {
    const nomes = separarListaNomes(matchMateria[1]);
    const prioridade: 1 | 2 | 3 = /urgent|important|dif[íi]cil|prioridade/i.test(lower) ? 3 : 2;
    for (const nome of nomes) {
      acoes.push({
        tipo: 'criar_materia',
        nome,
        prioridade,
        resumo: `Adicionar matéria "${nome}"`,
      });
    }
  }

  // 9. Preferência explícita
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
        'Não consegui identificar uma alteração exata. Tente algo como:\n• "Trabalho das 8h às 17h, levo 40 min de volta"\n• "Quero treinar musculação 4x e estudar Cálculo II e Redes"\n• "Hoje saio às 19h30 e tô morto"\n• "O que tenho hoje?"',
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
  const s = useRotina.getState();
  const contexto = {
    janelas: s.janelas,
    treinos: s.treinos,
    materias: s.materias,
    preferencias: s.preferencias,
    diaAtual: s.diaAtual,
  };

  if (supabaseConfigurado) {
    const { data: sessaoData } = await supabase.auth.getSession();
    if (sessaoData.session) {
      try {
        const { data, error } = await supabase.functions.invoke('chat-rotina', {
          body: { mensagem, contexto },
        });
        if (!error && data && Array.isArray(data.acoes)) {
          return {
            respostaTexto: data.respostaTexto || 'Confira as mudanças sugeridas:',
            acoes: data.acoes,
            origem: 'gemini',
          };
        }
      } catch {
        // Cai para chave direta ou interpretador local
      }
    }
  }

  const geminiKeyLocal = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();
  if (geminiKeyLocal) {
    try {
      const { chamarGeminiDireto } = await import('@/lib/geminiChat');
      return await chamarGeminiDireto(geminiKeyLocal, mensagem, contexto);
    } catch {
      // Cai para o interpretador local se houver erro de rede/chave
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
      case 'dia_caotico':
        s.ativarDiaCaotico();
        break;
      case 'descanso_planejado':
        s.ativarDescansoPlanejado();
        break;
      case 'remover_materia':
        s.removerMateria(acao.id);
        break;
      case 'remover_treino':
        s.removerTreino(acao.id);
        break;
      case 'salvar_preferencia':
        s.adicionarPreferencia(acao.texto);
        break;
    }
  }
}
