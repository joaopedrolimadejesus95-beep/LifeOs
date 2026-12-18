import { calcularNivel, calcularSequencia, somarBarras } from '@/lib/evolucao';
import type { AcaoChat, RespostaAssistente } from '@/lib/interpretadorChat';
import { dataLocalISO } from '@/lib/motor';
import { useRotina } from '@/stores/rotina';

export type MotivoFallbackIa =
  | 'economia'
  | 'cooldown'
  | 'limite_minuto'
  | 'limite_hora'
  | 'circuito_aberto'
  | 'gemini_indisponivel'
  | 'ia_desativada';

/**
 * Decide se a mensagem pode ser atendida 100% localmente sem gastar cota do Gemini
 * (consultas diretas de status, saudações simples e comandos estruturados inequívocos).
 */
export function deveEconomizarGemini(mensagem: string, acoesLocais: AcaoChat[]): boolean {
  const texto = mensagem.trim();
  const lower = texto.toLowerCase();

  // Perguntas abertas de explicação/tutoria ou pedidos de playlist vão ao Gemini (quando disponível)
  if (
    /(explica|por que|como funciona|me d[áa] quest|flashcard|resum|playlist|spotify|m[úu]sica|trilha)/i.test(
      lower
    )
  ) {
    return false;
  }

  // Saudações e agradecimentos curtos
  if (
    /^(oi|ol[áa]|e a[íi]|bom dia|boa tarde|boa noite|tudo bem|valeu|obrigad[oa])[!?. ]*$/i.test(
      lower
    )
  ) {
    return true;
  }

  // Consultas diretas sobre hoje / progresso
  if (
    /(o que tenho hoje|como est[áa] meu dia|qual meu modo|resumo de hoje|meu progresso|minha sequ[êe]ncia)/i.test(
      lower
    ) &&
    texto.length <= 70
  ) {
    return true;
  }

  // Comandos diretos e inequívocos que o parser local já resolve sem ambiguidade
  if (acoesLocais.length === 1) {
    const t = acoesLocais[0].tipo;
    if (
      t === 'dia_caotico' ||
      t === 'descanso_planejado' ||
      t === 'remover_materia' ||
      t === 'remover_treino'
    ) {
      return true;
    }
  }

  return false;
}

function prefixoFallback(motivo?: MotivoFallbackIa, esperarSeg?: number): string {
  if (!motivo || motivo === 'economia' || motivo === 'ia_desativada') return '';
  if (motivo === 'circuito_aberto' || motivo === 'gemini_indisponivel') {
    const tempo = esperarSeg && esperarSeg > 5 ? ` (tenta de novo em ~${esperarSeg}s)` : '';
    return `[Modo local limitado — Gemini indisponível${tempo}]\n\n`;
  }
  const tempo = esperarSeg ? ` Aguarde ~${esperarSeg}s para usar o Gemini completo.` : '';
  return `[Modo local econômico — trava de uso ativa.${tempo}]\n\n`;
}

function resumirPrioridades(): string {
  const s = useRotina.getState();
  const agoraMs = Date.now();
  const pendentes = (s.entregas ?? [])
    .filter((e) => !e.concluida)
    .sort((a, b) => {
      const ta = a.prazo ? new Date(a.prazo).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.prazo ? new Date(b.prazo).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  const materias = [...(s.materias ?? [])].sort((a, b) => b.prioridade - a.prioridade);
  const blocosPendentes = (s.diaAtual?.blocos ?? []).filter((b) => b.status === 'pendente');

  const partes: string[] = [];
  if (pendentes.length > 0) {
    const top = pendentes[0];
    const dias = top.prazo
      ? Math.max(0, Math.ceil((new Date(top.prazo).getTime() - agoraMs) / 86_400_000))
      : null;
    partes.push(
      `1. Prioridade máxima: **${top.titulo}**${dias !== null ? ` (vence em ${dias} dia(s))` : ''}.`
    );
  }
  if (blocosPendentes.length > 0) {
    const prox = blocosPendentes[0];
    partes.push(
      `2. Próximo bloco de hoje: **${prox.titulo}** (${prox.duracao_min} min${prox.inicio ? ` às ${prox.inicio}` : ''}).`
    );
  }
  if (materias.length > 0) {
    partes.push(
      `3. Matéria de maior peso: **${materias[0].nome}** (prioridade ${materias[0].prioridade}).`
    );
  }

  if (partes.length === 0) {
    return 'Sua agenda ainda está leve: me diga seu horário de trabalho, um treino ou matéria que eu organizo suas prioridades na hora.';
  }
  return `Pelo que você tem cadastrado agora:\n${partes.join('\n')}`;
}

function responderEstudoLimitado(lower: string): string {
  const s = useRotina.getState();
  const materias = s.materias ?? [];
  const entregasPendentes = (s.entregas ?? []).filter((e) => !e.concluida);
  const blocoEstudo = s.diaAtual?.blocos.find((b) => b.tipo === 'estudo' || b.tipo === 'entrega');
  const modo = s.diaAtual?.modo ?? 'padrao';
  const duracao =
    blocoEstudo?.duracao_min ?? (modo === 'sobrevivencia' ? 10 : modo === 'reduzido' ? 25 : 45);

  const materiaCitada = materias.find((m) => lower.includes(m.nome.toLowerCase()))?.nome;
  const temaDaFrase = lower
    .match(/(?:sobre|para|de)\s+([a-záéíóúâêôãõç0-9\s]{2,35})/i)?.[1]
    ?.replace(/\b(revisão|questões|prova|hoje|amanhã)\b/gi, '')
    .trim();
  const tema =
    materiaCitada ??
    (temaDaFrase && temaDaFrase.length >= 2 ? temaDaFrase : undefined) ??
    entregasPendentes[0]?.titulo ??
    materias[0]?.nome ??
    'o assunto principal da sua semana';

  if (/(quest[õo]es|quiz|simulado|flashcard)/i.test(lower)) {
    return (
      `Roteiro rápido de auto-teste para **${tema}** (${duracao} min, modo ${modo}):\n` +
      `1. **Conceito central:** explique em 3 frases simples o que é ${tema} sem olhar o material.\n` +
      `2. **Aplicação:** escolha 2 exercícios parecidos com os da prova e resolva cronometrando ${Math.max(6, Math.round(duracao * 0.5))} min.\n` +
      `3. **Checklist de erro:** anote onde travou para revisar amanhã.\n` +
      `*(Questões inéditas geradas por IA voltam assim que o Gemini sair da pausa.)*`
    );
  }

  if (duracao <= 15) {
    return (
      `Plano curto para **${tema}** (${duracao} min · modo ${modo}):\n` +
      `• 3 min: relembre os 3 tópicos principais de memória\n` +
      `• ${Math.max(5, duracao - 5)} min: resolva 1 exercício objetivo ou revise um resumo-chave\n` +
      `• 2 min: anote o ponto de parada.`
    );
  }

  const teoria = Math.round(duracao * 0.35);
  const pratica = duracao - teoria - 5;
  return (
    `Plano de estudo para **${tema}** (${duracao} min · modo ${modo}):\n` +
    `• ${teoria} min — revisão ativa dos pontos que mais caem\n` +
    `• ${pratica} min — prática direta com exercícios ou lista\n` +
    `• 5 min — fechar anotando dúvidas pendentes.`
  );
}

function responderProgressoLocal(): string {
  const s = useRotina.getState();
  const eventos = s.eventosXp ?? [];
  const barras = somarBarras(eventos);
  const totalXp = barras.foco + barras.corpo + barras.consistencia;
  const { nivel, paraProximo } = calcularNivel(totalXp);
  const seq = calcularSequencia(eventos, s.diaAtual?.data ?? dataLocalISO());
  const pendentes = (s.entregas ?? []).filter((e) => !e.concluida).length;

  return (
    `Resumo atual do seu progresso:\n` +
    `• **Nível ${nivel}** (${totalXp} XP · faltam ${paraProximo} XP para o próximo nível)\n` +
    `• **Sequência:** ${seq} dia(s) ativo(s)\n` +
    `• **Rotina cadastrada:** ${(s.treinos ?? []).length} treino(s), ${(s.materias ?? []).length} matéria(s), ${pendentes} entrega(s) pendente(s).`
  );
}

/**
 * Mini-LLM local limitada usada quando o Gemini está fora do ar, em pausa por cota/trava
 * ou quando a economia automática decide responder sem chamar a nuvem.
 */
export function responderComLlmLocalLimitada(params: {
  mensagem: string;
  baseLocal: RespostaAssistente;
  motivo?: MotivoFallbackIa;
  esperarSeg?: number;
}): RespostaAssistente {
  const { mensagem, baseLocal, motivo, esperarSeg } = params;
  const lower = mensagem.trim().toLowerCase();
  const aviso = prefixoFallback(motivo, esperarSeg);

  // Se o interpretador local gerou ações estruturadas ou resposta específica (consulta hoje, remoção), preserva
  const ehFallbackOuEstudoBasico =
    baseLocal.respostaTexto.startsWith('Não consegui identificar') ||
    baseLocal.respostaTexto.startsWith('Para montar seu plano de estudos') ||
    baseLocal.respostaTexto.startsWith('Plano de estudo ajustado') ||
    baseLocal.respostaTexto.startsWith('No seu ritmo atual');
  if (baseLocal.acoes.length > 0 || !ehFallbackOuEstudoBasico) {
    return {
      ...baseLocal,
      respostaTexto: `${aviso}${baseLocal.respostaTexto}`,
      origem: 'local',
      motivoFallback: motivo,
    };
  }

  const s = useRotina.getState();
  const modo = s.diaAtual?.modo ?? 'padrao';
  const blocosPendentes = (s.diaAtual?.blocos ?? []).filter((b) => b.status === 'pendente');

  if (
    /^(oi|ol[áa]|e a[íi]|bom dia|boa tarde|boa noite|tudo bem)[!?. ]*$/i.test(lower)
  ) {
    const proxTxt = blocosPendentes[0]
      ? `Seu próximo bloco é **${blocosPendentes[0].titulo}** (${blocosPendentes[0].duracao_min} min).`
      : 'Você está sem blocos pendentes no momento.';
    return {
      respostaTexto: `${aviso}Oi! Hoje você está no modo **${modo}**. ${proxTxt} Posso ajustar horários, montar um plano rápido de estudo ou criar uma playlist.`,
      acoes: [],
      origem: 'local',
      motivoFallback: motivo,
    };
  }

  if (/^(obrigad[oa]|valeu|show|perfeito|tmj|beleza)[!?. ]*$/i.test(lower)) {
    return {
      respostaTexto: `${aviso}Disponha! Se precisar reduzir algum bloco hoje ou ajustar treino/estudo, é só mandar aqui.`,
      acoes: [],
      origem: 'local',
      motivoFallback: motivo,
    };
  }

  if (
    /(meu progresso|quantos xp|minha sequ[êe]ncia|como estou|resumo da semana|quantos treinos|quantas mat)/i.test(
      lower
    )
  ) {
    return {
      respostaTexto: `${aviso}${responderProgressoLocal()}`,
      acoes: [],
      origem: 'local',
      motivoFallback: motivo,
    };
  }

  if (
    /(prioriz|o que fa[çc]o|qual entrega|mais urgente|sem tempo|n[ãa]o consigo focar|desanimad|travad|perdido)/i.test(
      lower
    )
  ) {
    const dicaFoco =
      /(n[ãa]o consigo focar|sem tempo|desanimad|travad)/i.test(lower)
        ? '\n\nDica: se o dia estiver pesado, diga **"Hoje tô cansado"** ou **"Dia caótico hoje"** que eu encurto seus blocos para 5–10 min.'
        : '';
    return {
      respostaTexto: `${aviso}${resumirPrioridades()}${dicaFoco}`,
      acoes: [],
      origem: 'local',
      motivoFallback: motivo,
    };
  }

  if (
    /(me ajuda|como estud|plano de estud|revisar|o que estud|explica|quest[õo]es|quiz|flashcard|resum)/i.test(
      lower
    )
  ) {
    return {
      respostaTexto: `${aviso}${responderEstudoLimitado(lower)}`,
      acoes: [],
      origem: 'local',
      motivoFallback: motivo,
    };
  }

  const exemploMateria = s.materias?.[0]?.nome ?? 'Cálculo II';
  return {
    respostaTexto:
      `${aviso}Consigo te ajudar direto pelo assistente local com:\n` +
      `• **Ajustar rotina:** "Trabalho das 8h às 17h, levo 40 min de volta" ou "Hoje saio às 20h e tô cansado"\n` +
      `• **Prioridades e provas:** "O que priorizar hoje?" ou "Prova de ${exemploMateria} amanhã"\n` +
      `• **Estudos e treino:** "Me ajuda a estudar ${exemploMateria}" ou "Treinar musculação 4x"\n` +
      `• **Spotify:** "Cria uma playlist de rock pro treino"`,
    acoes: [],
    origem: 'local',
    motivoFallback: motivo,
  };
}
