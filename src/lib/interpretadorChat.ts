import { calcularNivel, calcularSequencia, somarBarras } from '@/lib/evolucao';
import { lerConsentimentoLgpd } from '@/lib/lgpd';
import {
  deveEconomizarGemini,
  responderComLlmLocalLimitada,
  type MotivoFallbackIa,
} from '@/lib/llmLocalLimitada';
import { dataLocalISO, horaDeMinutos } from '@/lib/motor';
import { urlBuscaSpotify, type AtividadePlaylist, type PlaylistGerada } from '@/lib/spotify';
import { supabase, supabaseConfigurado } from '@/lib/supabase';
import {
  lerCacheRespostaIa,
  podeChamarGemini,
  registrarFalhaGemini,
  registrarSucessoGemini,
  registrarTentativaGemini,
  salvarCacheRespostaIa,
} from '@/lib/travaIa';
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
      tipo: 'atualizar_treino';
      id: string;
      nome?: string;
      duracao_completa?: number;
      duracao_express?: number;
      dias_semana?: number[];
      resumo: string;
    }
  | {
      tipo: 'criar_materia';
      nome: string;
      prioridade: 1 | 2 | 3;
      resumo: string;
    }
  | {
      tipo: 'atualizar_materia';
      id: string;
      nome?: string;
      prioridade?: 1 | 2 | 3;
      resumo: string;
    }
  | {
      tipo: 'criar_entrega';
      titulo: string;
      dias_prazo: number;
      resumo: string;
    }
  | {
      tipo: 'concluir_entrega';
      id: string;
      titulo: string;
      resumo: string;
    }
  | {
      tipo: 'remover_entrega';
      id: string;
      titulo: string;
      resumo: string;
    }
  | {
      tipo: 'reorganizar_dia';
      energia: NivelEnergia;
      fim_real?: string;
      resumo: string;
    }
  | {
      tipo: 'gerenciar_bloco_hoje';
      bloco_id: string;
      acao_bloco: 'concluir' | 'reduzir' | 'micro' | 'adiar';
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
    }
  | {
      tipo: 'criar_playlist_spotify';
      nome: string;
      atividade: AtividadePlaylist;
      estilo: string;
      descricao: string;
      faixas: { titulo: string; artista: string }[];
      treino_id?: string;
      resumo: string;
    };

export type MensagemHistoricoChat = {
  autor: 'usuario' | 'assistente';
  texto: string;
};

export type RespostaAssistente = {
  respostaTexto: string;
  acoes: AcaoChat[];
  origem: 'gemini' | 'local';
  motivoFallback?: MotivoFallbackIa;
};

export type ResultadoAplicacaoChat = {
  notasResultado: string[];
  playlistsCriadas: PlaylistGerada[];
};

export function geminiConfiguradoNoCliente(): boolean {
  return (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim().length > 0;
}

function normalizarHora(h: string, m?: string): string {
  const horaNum = Math.max(0, Math.min(23, Number(h) || 0));
  const minNum = Math.max(0, Math.min(59, Number(m) || 0));
  return `${String(horaNum).padStart(2, '0')}:${String(minNum).padStart(2, '0')}`;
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
  if (/meia\s+hora[^,.!?]{0,25}(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i.test(lower)) {
    return 30;
  }
  const matchHoraMin = lower.match(
    /(\d+)\s*h\s*(\d{2})[^,.!?]{0,20}(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i
  );
  if (matchHoraMin) return Number(matchHoraMin[1]) * 60 + Number(matchHoraMin[2]);

  const matchHoras = lower.match(
    /(\d+)\s*h(?:ora)?s?\s*(?:de\s+)?(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i
  );
  if (matchHoras) return Number(matchHoras[1]) * 60;

  const matchMin =
    lower.match(/(\d{1,3})\s*(?:min|minutos)\s*(?:de\s+|para\s+)?(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i) ||
    lower.match(/(?:levo|leva|gasto|demoro|são)\s*(\d{1,3})\s*(?:min|minutos)[^,.!?]{0,25}(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/i) ||
    lower.match(/(?:volta|tr[âa]nsito|deslocamento|[ôo]nibus)[^0-9,.!?]{0,18}(\d{1,3})\s*(?:min|minutos)/i);
  return matchMin ? Number(matchMin[1]) : 30;
}

function separarListaNomes(bruto: string): string[] {
  const limpo = bruto
    .replace(
      /(?:^|\s)(à noite|de manhã|à tarde|de tarde|nos dias livres|todos os dias)(?=$|[\s,.!?])/gi,
      ''
    )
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

function responderAuxilioEstudoLocal(): string {
  const s = useRotina.getState();
  const materias = s.materias ?? [];
  const entregasPendentes = (s.entregas ?? []).filter((e) => !e.concluida);
  const blocoEstudo = s.diaAtual?.blocos.find((b) => b.tipo === 'estudo' || b.tipo === 'entrega');
  const modo = s.diaAtual?.modo ?? 'padrao';
  const duracao = blocoEstudo?.duracao_min ?? (modo === 'sobrevivencia' ? 10 : modo === 'reduzido' ? 25 : 45);

  if (materias.length === 0 && entregasPendentes.length === 0) {
    return (
      'Para montar seu plano de estudos de acordo com a rotina, me diga primeiro quais matérias você está cursando ou qual prova vem aí.\n' +
      'Ex.: "Estudar Cálculo II e Redes"'
    );
  }

  const focoPrincipal = entregasPendentes[0]?.titulo ?? materias[0]?.nome ?? 'sua matéria prioritária';
  if (duracao <= 15) {
    return (
      `No seu ritmo atual (${modo}), vale focar em **${focoPrincipal}** em ${duracao} min leves:\n` +
      `• 3 min: relembre o tópico central sem olhar anotações\n` +
      `• ${Math.max(5, duracao - 5)} min: resolva 1 exercício curto ou leia um resumo-chave\n` +
      `• 2 min: anote onde parou para retomar amanhã.`
    );
  }

  const parteTeoria = Math.round(duracao * 0.35);
  const partePratica = duracao - parteTeoria - 5;
  return (
    `Plano de estudo ajustado à sua rotina de hoje (${duracao} min, modo ${modo}) para **${focoPrincipal}**:\n` +
    `• ${parteTeoria} min — revisão ativa dos conceitos principais\n` +
    `• ${partePratica} min — prática com questões ou lista de exercícios\n` +
    `• 5 min — fechamento anotando suas dúvidas.`
  );
}

function sugerirPlaylistLocal(lower: string): AcaoChat {
  const preferencias = (useRotina.getState().preferencias ?? []).join(' ').toLowerCase();
  const combinado = `${lower} ${preferencias}`;

  const atividade: AtividadePlaylist = /along|leve|caminh|express|relax|descans/i.test(lower)
    ? 'treino_leve'
    : /treino|academia|muscula|corrida|correr|cardio|pesado/i.test(lower)
      ? 'treino'
      : 'estudo';

  if (atividade === 'treino') {
    const querRock = /rock|metal|punk/i.test(combinado);
    const querTrapRap = /rap|trap|hip[- ]?hop|funk/i.test(combinado);
    const estilo = querRock
      ? 'Rock & Energia Alta'
      : querTrapRap
        ? 'Hip-Hop, Trap & Ritmo Forte'
        : 'Eletrônica & Treino Intenso';
    const faixas = querRock
      ? [
          { titulo: 'Till I Collapse', artista: 'Eminem' },
          { titulo: 'Numb', artista: 'Linkin Park' },
          { titulo: 'Back In Black', artista: 'AC/DC' },
          { titulo: 'Seven Nation Army', artista: 'The White Stripes' },
          { titulo: 'Can’t Stop', artista: 'Red Hot Chili Peppers' },
          { titulo: 'Killing In The Name', artista: 'Rage Against The Machine' },
          { titulo: 'Do I Wanna Know?', artista: 'Arctic Monkeys' },
          { titulo: 'Tempo Perdido', artista: 'Legião Urbana' },
        ]
      : querTrapRap
        ? [
            { titulo: 'HUMBLE.', artista: 'Kendrick Lamar' },
            { titulo: 'POWER', artista: 'Kanye West' },
            { titulo: 'Lose Yourself', artista: 'Eminem' },
            { titulo: 'SICKO MODE', artista: 'Travis Scott' },
            { titulo: 'Vida Loka, Pt. 1', artista: 'Racionais MC’s' },
            { titulo: 'Industry Baby', artista: 'Lil Nas X' },
            { titulo: 'Stronger', artista: 'Kanye West' },
            { titulo: 'God’s Plan', artista: 'Drake' },
          ]
        : [
            { titulo: 'Titanium', artista: 'David Guetta' },
            { titulo: 'Levels', artista: 'Avicii' },
            { titulo: 'Blinding Lights', artista: 'The Weeknd' },
            { titulo: 'One More Time', artista: 'Daft Punk' },
            { titulo: 'Don’t You Worry Child', artista: 'Swedish House Mafia' },
            { titulo: 'Alok & Zeeba - Hear Me Now', artista: 'Alok' },
            { titulo: 'Animals', artista: 'Martin Garrix' },
            { titulo: 'Turn Down for What', artista: 'DJ Snake' },
          ];

    return {
      tipo: 'criar_playlist_spotify',
      nome: `LifeOs · ${estilo}`,
      atividade,
      estilo,
      descricao: `Playlist criada pelo LifeOs para treino (${estilo}).`,
      faixas,
      resumo: `Playlist "${`LifeOs · ${estilo}`}" (${faixas.length} faixas) para treino`,
    };
  }

  if (atividade === 'treino_leve') {
    const estilo = 'Groove Leve & Mobilidade';
    const faixas = [
      { titulo: 'Sunflower', artista: 'Post Malone' },
      { titulo: 'Electric Feel', artista: 'MGMT' },
      { titulo: 'Heat Waves', artista: 'Glass Animals' },
      { titulo: 'Put Your Records On', artista: 'Corinne Bailey Rae' },
      { titulo: 'Levitating', artista: 'Dua Lipa' },
      { titulo: 'Céu Azul', artista: 'Charlie Brown Jr.' },
      { titulo: 'Better Together', artista: 'Jack Johnson' },
      { titulo: 'Get Lucky', artista: 'Daft Punk' },
    ];
    return {
      tipo: 'criar_playlist_spotify',
      nome: 'LifeOs · Treino Leve',
      atividade,
      estilo,
      descricao: 'Playlist criada pelo LifeOs para dias reduzidos, caminhada ou alongamento.',
      faixas,
      resumo: `Playlist "LifeOs · Treino Leve" (${faixas.length} faixas) para treino leve`,
    };
  }

  const querMpbIndie = /mpb|indie|ac[úu]st|viol[ãa]o|calmo/i.test(combinado);
  const estilo = querMpbIndie ? 'Indie & Acústico Suave' : 'Lo-Fi & Foco Profundo';
  const faixas = querMpbIndie
    ? [
        { titulo: 'Velha Infância', artista: 'Tribalistas' },
        { titulo: 'Oração ao Tempo', artista: 'Caetano Veloso' },
        { titulo: 'Pra Você Guardei o Amor', artista: 'Nando Reis' },
        { titulo: 'Banana Pancakes', artista: 'Jack Johnson' },
        { titulo: 'Bloom', artista: 'The Paper Kites' },
        { titulo: 'Holocene', artista: 'Bon Iver' },
        { titulo: 'De Janeiro a Janeiro', artista: 'Roberta Campos' },
        { titulo: 'Flightless Bird, American Mouth', artista: 'Iron & Wine' },
      ]
    : [
        { titulo: 'Snowman', artista: 'WYS' },
        { titulo: 'Affection', artista: 'Jinsang' },
        { titulo: 'Nuvole Bianche', artista: 'Ludovico Einaudi' },
        { titulo: 'Feather', artista: 'Nujabes' },
        { titulo: 'Aruarian Dance', artista: 'Nujabes' },
        { titulo: 'River Flows in You', artista: 'Yiruma' },
        { titulo: 'Time', artista: 'Hans Zimmer' },
        { titulo: 'Gymnopédie No. 1', artista: 'Erik Satie' },
      ];

  return {
    tipo: 'criar_playlist_spotify',
    nome: `LifeOs · ${estilo}`,
    atividade: 'estudo',
    estilo,
    descricao: `Playlist criada pelo LifeOs para estudos (${estilo}).`,
    faixas,
    resumo: `Playlist "LifeOs · ${estilo}" (${faixas.length} faixas) para estudos`,
  };
}

/**
 * Interpretador local para funcionar offline e no modo demonstração.
 * Transforma linguagem natural em ações estruturadas que o usuário confirma antes de salvar.
 */
export function interpretarMensagemLocal(mensagem: string): RespostaAssistente {
  const texto = mensagem.trim();
  const lower = texto.toLowerCase();
  const acoes: AcaoChat[] = [];

  const pedidoAjudaEstudo =
    /(me ajuda|como estud|plano de estud|revisar|o que estud|explica|quest[õo]es)/i.test(lower);
  const pedidoPlaylist = /(playlist|spotify|m[úu]sica\s+para|som\s+para|trilha\s+para)/i.test(
    lower
  );

  // 0. Consulta sobre o dia atual
  if (
    !pedidoAjudaEstudo &&
    !pedidoPlaylist &&
    /(o que tenho hoje|como est[áa] meu dia|qual meu modo|resumo de hoje)/i.test(lower)
  ) {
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
  const matchTrabalho =
    lower.match(
      /(?:trabalh\w*|expediente)[^.\n]*?\bdas?\s+(\d{1,2})(?:h(\d{2})?|:(\d{2}))\s*(?:às|as|a|-|ate|até)\s*(\d{1,2})(?:h(\d{2})?|:(\d{2}))?/i
    ) ||
    lower.match(
      /(?:trabalh\w*|expediente)[^0-9\n]{0,20}(\d{1,2})(?:h(\d{2})?|:(\d{2}))\s*(?:às|as|a|-|ate|até)\s*(\d{1,2})(?:h(\d{2})?|:(\d{2}))?/i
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
    const cansado =
      /(morto|cansad|exausto|sem energia|esgotad|puxado)/i.test(lower) ||
      (/pesado/i.test(lower) && !/treino\s+pesado/i.test(lower));
    const energiaMedia = /(m[ée]dia|mais ou menos|ok|normal)/i.test(lower);
    const energiaAlta = /(animad|energia alta|dispost|bem demais|100%)/i.test(lower);

    if (
      !matchTrabalho &&
      (matchFimReal || cansado || (/hoje/i.test(lower) && (energiaMedia || energiaAlta)))
    ) {
      const energia: NivelEnergia = cansado
        ? 'baixa'
        : energiaAlta
          ? 'alta'
          : 'media';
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

  // 6. Treino (se não for remoção nem pedido exclusivo de playlist)
  if (
    !matchRemTreino &&
    !pedidoPlaylist &&
    /(treino|treinar|academia|muscula[çc][ãa]o|corrida|correr|pilates|nata[çc][ãa]o|caminhada)/i.test(
      lower
    )
  ) {
    const matchFreq = lower.match(/(\d)\s*x/);
    const dias = extrairDiasSemana(texto);
    const mapaFreqDias: Record<string, number[]> = {
      '1': [1],
      '2': [2, 4],
      '3': [1, 3, 5],
      '4': [1, 2, 4, 5],
      '5': [1, 2, 3, 4, 5],
      '6': [1, 2, 3, 4, 5, 6],
      '7': [0, 1, 2, 3, 4, 5, 6],
    };
    const dias_semana =
      dias.length > 0 ? dias : (mapaFreqDias[matchFreq?.[1] ?? '3'] ?? [1, 3, 5]);

    const textoSemTrabalhoEDeslocamento = lower
      .replace(matchTrabalho?.[0] ?? '', '')
      .replace(
        /\d{1,3}\s*(?:min|minutos)[^,.!?]{0,25}(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/gi,
        ''
      )
      .replace(
        /\d+\s*h(?:\s*\d{2}|(?:ora)?s?)[^,.!?]{0,25}(?:volta|tr[âa]nsito|casa|deslocamento|[ôo]nibus)/gi,
        ''
      );
    const matchDurMin = textoSemTrabalhoEDeslocamento.match(/(\d{2,3})\s*(?:min|minutos)/);
    const matchDurHora = textoSemTrabalhoEDeslocamento.match(/\b([1-3])\s*h(?:ora)?s?\b/);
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

  // 7. Entrega / Prova (evita capturar "Trabalho das 8h às 17h" ou pedido de ajuda)
  const matchEntrega =
    !matchTrabalho && !pedidoAjudaEstudo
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

  // 8. Matérias (suporta múltiplas separadas por vírgula ou "e", se não for remoção nem pedido de ajuda/playlist)
  const matchMateria = texto.match(/(?:estudar|mat[ée]ria(?:s)?(?:\s+de)?)\s+([^.!?]+)/i);
  if (
    !matchRemMateria &&
    !pedidoPlaylist &&
    !pedidoAjudaEstudo &&
    matchMateria &&
    !/para estudar|de estudar|estudar para/i.test(lower)
  ) {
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

  // 9. Playlist no Spotify
  if (pedidoPlaylist) {
    acoes.push(sugerirPlaylistLocal(lower));
  }

  // 10. Preferência explícita
  if (/(nunca|sempre|prefiro|evit[eo]|gosto de|curto)/i.test(lower) && acoes.length === 0) {
    acoes.push({
      tipo: 'salvar_preferencia',
      texto,
      resumo: `Lembrar preferência: "${texto}"`,
    });
  }

  // 11. Auxílio nos estudos no modo local
  if (acoes.length === 0 && pedidoAjudaEstudo) {
    return {
      respostaTexto: responderAuxilioEstudoLocal(),
      acoes: [],
      origem: 'local',
    };
  }

  if (acoes.length === 0) {
    return {
      respostaTexto:
        'Não consegui identificar uma alteração exata. Tente algo como:\n• "Trabalho das 8h às 17h, levo 40 min de volta"\n• "Quero treinar musculação 4x e estudar Cálculo II e Redes"\n• "Cria uma playlist de rock pro meu treino"\n• "Me ajuda a estudar pro que tenho hoje"',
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

async function montarContextoRico() {
  const s = useRotina.getState();
  const agora = new Date();
  const diasSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const hojeISO = dataLocalISO(agora);

  const eventosXp = s.eventosXp ?? [];
  const barras = somarBarras(eventosXp);
  const totalXp = barras.foco + barras.corpo + barras.consistencia;
  const nivelInfo = calcularNivel(totalXp);

  let spotifyConectado = false;
  let gostoMusical = null;
  try {
    const auth = await import('@/lib/spotifyAuth');
    spotifyConectado = await auth.temTokenSpotifyUtilizavel();
    if (spotifyConectado) {
      gostoMusical = await auth.obterGostoMusicalSpotify();
    }
  } catch {
    // Ambiente de teste ou sem Spotify configurado
  }

  const entregasCompactas = (s.entregas ?? [])
    .filter((e) => !e.concluida)
    .slice(0, 12)
    .map((e) => ({ id: e.id, titulo: e.titulo, prazo: e.prazo }));

  return {
    agora: {
      dataISO: hojeISO,
      horaAtual: horaDeMinutos(agora.getHours() * 60 + agora.getMinutes()),
      diaSemanaNumero: agora.getDay(),
      diaSemanaNome: diasSemana[agora.getDay()],
    },
    janelas: s.janelas,
    treinos: s.treinos,
    materias: s.materias,
    entregas: entregasCompactas,
    preferencias: (s.preferencias ?? []).slice(-10),
    diaAtual: s.diaAtual,
    evolucao: {
      sequenciaDias: calcularSequencia(eventosXp, hojeISO),
      nivel: nivelInfo.nivel,
      xpTotal: totalXp,
      blocosConcluidosHoje: (s.diaAtual?.blocos ?? []).filter((b) => b.status === 'concluido')
        .length,
    },
    spotify: {
      conectado: spotifyConectado,
      gostoMusical,
      playlistsAtuais: s.integracoes?.spotify,
    },
  };
}

export async function enviarParaAssistente(
  mensagem: string,
  historico?: MensagemHistoricoChat[]
): Promise<RespostaAssistente> {
  const baseLocal = interpretarMensagemLocal(mensagem);
  const consentimento = await lerConsentimentoLgpd();
  if (consentimento && !consentimento.autorizouIa) {
    return responderComLlmLocalLimitada({
      mensagem,
      baseLocal,
      motivo: 'ia_desativada',
    });
  }

  // 1. Economia automática: resolve comandos diretos e consultas simples sem gastar cota do Gemini
  if (deveEconomizarGemini(mensagem, baseLocal.acoes)) {
    return responderComLlmLocalLimitada({
      mensagem,
      baseLocal,
      motivo: 'economia',
    });
  }

  const contexto = await montarContextoRico();
  const geminiKeyLocal = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();
  const temProvedorGemini = supabaseConfigurado || Boolean(geminiKeyLocal);

  if (!temProvedorGemini) {
    return responderComLlmLocalLimitada({
      mensagem,
      baseLocal,
      motivo: 'economia',
    });
  }

  // 2. Cache curto para evitar chamadas repetidas com a mesma pergunta e mesma rotina
  const chaveCache = [
    mensagem.trim().toLowerCase(),
    contexto.diaAtual?.modo ?? 'padrao',
    contexto.diaAtual?.blocos.map((b) => `${b.id}:${b.status}`).join(',') ?? '',
    contexto.materias.length,
    contexto.treinos.length,
    contexto.entregas.length,
  ].join('|');

  const cacheada = lerCacheRespostaIa<RespostaAssistente>(chaveCache);
  if (cacheada) {
    return cacheada;
  }

  // 3. Travas de frequência, cooldown e circuit-breaker
  const trava = podeChamarGemini();
  if (!trava.permitido) {
    return responderComLlmLocalLimitada({
      mensagem,
      baseLocal,
      motivo: trava.motivo,
      esperarSeg: trava.esperarSeg,
    });
  }

  let erroRecente: unknown = null;
  let podeTentarChaveDireta = Boolean(geminiKeyLocal);

  if (supabaseConfigurado) {
    try {
      const { data: sessaoData } = await supabase.auth.getSession();
      if (sessaoData.session) {
        registrarTentativaGemini();
        const { data, error } = await supabase.functions.invoke('chat-rotina', {
          body: { mensagem, contexto, historico },
        });
        if (!error && data && Array.isArray(data.acoes)) {
          const { normalizarAcaoGemini } = await import('@/lib/geminiChat');
          const acoesValidadas = (data.acoes as Record<string, unknown>[])
            .map((a) => normalizarAcaoGemini(String(a?.tipo ?? ''), a ?? {}))
            .filter((a): a is AcaoChat => Boolean(a));
          const resp: RespostaAssistente = {
            respostaTexto: data.respostaTexto || 'Confira as mudanças sugeridas:',
            acoes: acoesValidadas,
            origem: 'gemini',
          };
          registrarSucessoGemini();
          salvarCacheRespostaIa(chaveCache, resp);
          return resp;
        }
        if (error) {
          erroRecente = error;
          const fal = registrarFalhaGemini(error);
          // Se foi cota/rate limit ou abriu o circuito, não insistir na chave local
          if (fal.circuitoAberto || fal.cotaEsgotada) {
            podeTentarChaveDireta = false;
          }
        }
      }
    } catch (err) {
      erroRecente = err;
      const fal = registrarFalhaGemini(err);
      if (fal.circuitoAberto || fal.cotaEsgotada) {
        podeTentarChaveDireta = false;
      }
    }
  }

  if (podeTentarChaveDireta && podeChamarGemini().permitido) {
    try {
      registrarTentativaGemini();
      const { chamarGeminiDireto } = await import('@/lib/geminiChat');
      const resp = await chamarGeminiDireto(geminiKeyLocal, mensagem, contexto, historico);
      registrarSucessoGemini();
      salvarCacheRespostaIa(chaveCache, resp);
      return resp;
    } catch (err) {
      erroRecente = err;
      registrarFalhaGemini(err);
    }
  }

  const estadoAposFalha = podeChamarGemini();
  const motivoFinal: MotivoFallbackIa =
    estadoAposFalha.motivo === 'circuito_aberto' ? 'circuito_aberto' : 'gemini_indisponivel';
  return responderComLlmLocalLimitada({
    mensagem,
    baseLocal,
    motivo: erroRecente ? motivoFinal : 'gemini_indisponivel',
    esperarSeg: estadoAposFalha.esperarSeg,
  });
}

/** Aplica um lote de ações síncronas confirmadas pelo usuário na store da rotina */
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
      case 'atualizar_treino':
        s.atualizarTreino?.(acao.id, {
          ...(acao.nome !== undefined ? { nome: acao.nome } : {}),
          ...(acao.duracao_completa !== undefined ? { duracao_completa: acao.duracao_completa } : {}),
          ...(acao.duracao_express !== undefined ? { duracao_express: acao.duracao_express } : {}),
          ...(acao.dias_semana !== undefined ? { dias_semana: acao.dias_semana } : {}),
        });
        break;
      case 'criar_materia':
        s.adicionarMateria({ nome: acao.nome, prioridade: acao.prioridade });
        break;
      case 'atualizar_materia':
        s.atualizarMateria?.(acao.id, {
          ...(acao.nome !== undefined ? { nome: acao.nome } : {}),
          ...(acao.prioridade !== undefined ? { prioridade: acao.prioridade } : {}),
        });
        break;
      case 'criar_entrega': {
        const diasSeguro = Number.isFinite(acao.dias_prazo) ? Math.max(0, acao.dias_prazo) : 3;
        const prazo = new Date(Date.now() + diasSeguro * 24 * 60 * 60 * 1000).toISOString();
        s.adicionarEntrega({ titulo: acao.titulo, prazo, concluida: false });
        break;
      }
      case 'concluir_entrega':
        s.alternarEntregaConcluida?.(acao.id);
        break;
      case 'remover_entrega':
        s.removerEntrega?.(acao.id);
        break;
      case 'reorganizar_dia':
        if (acao.fim_real) s.registrarFimExpediente(acao.energia, acao.fim_real);
        else s.recalcularDiaHoje({ energia: acao.energia });
        break;
      case 'gerenciar_bloco_hoje':
        if (acao.acao_bloco === 'concluir') s.concluirBloco?.(acao.bloco_id);
        else if (acao.acao_bloco === 'reduzir') s.reduzirBloco?.(acao.bloco_id);
        else if (acao.acao_bloco === 'micro') s.microPassoBloco?.(acao.bloco_id);
        else if (acao.acao_bloco === 'adiar') s.moverBloco?.(acao.bloco_id);
        break;
      case 'dia_caotico':
        s.ativarDiaCaotico?.();
        break;
      case 'descanso_planejado':
        s.ativarDescansoPlanejado();
        break;
      case 'remover_materia':
        s.removerMateria?.(acao.id);
        break;
      case 'remover_treino':
        s.removerTreino?.(acao.id);
        break;
      case 'salvar_preferencia':
        s.adicionarPreferencia(acao.texto);
        break;
    }
  }
}

/** Aplica ações da rotina e executa integrações assíncronas como criação real de playlist no Spotify */
export async function aplicarAcoesChatAsync(acoes: AcaoChat[]): Promise<ResultadoAplicacaoChat> {
  aplicarAcoesChat(acoes);

  const notasResultado: string[] = [];
  const playlistsCriadas: PlaylistGerada[] = [];
  const s = useRotina.getState();

  for (const acao of acoes) {
    if (acao.tipo !== 'criar_playlist_spotify') continue;

    let resultado = {
      criadaNoSpotify: false,
      id: undefined as string | undefined,
      nome: acao.nome,
      webUrl: urlBuscaSpotify(`${acao.nome} ${acao.faixas[0]?.artista ?? ''}`.trim()),
      uri: undefined as string | undefined,
      faixasAdicionadas: 0,
      aviso: 'Playlist salva no app.',
    };

    try {
      const { criarPlaylistSpotifyPersonalizada } = await import('@/lib/spotifyAuth');
      const resSpotify = await criarPlaylistSpotifyPersonalizada({
        nome: acao.nome,
        descricao: acao.descricao,
        faixas: acao.faixas,
      });
      resultado = {
        ...resultado,
        ...resSpotify,
      };
    } catch {
      // Mantém fallback local
    }

    const playlistSalva: PlaylistGerada = {
      id:
        resultado.id ??
        `pl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      nome: resultado.nome,
      atividade: acao.atividade,
      estilo: acao.estilo,
      descricao: acao.descricao,
      webUrl: resultado.webUrl,
      uri: resultado.uri,
      criadaNoSpotify: resultado.criadaNoSpotify,
      faixas: acao.faixas.map((f) => ({
        titulo: f.titulo,
        artista: f.artista,
        buscaUrl: urlBuscaSpotify(`${f.titulo} ${f.artista}`),
      })),
      criadaEm: new Date().toISOString(),
    };

    s.registrarPlaylistGerada?.(playlistSalva, acao.treino_id);
    playlistsCriadas.push(playlistSalva);

    if (resultado.criadaNoSpotify) {
      notasResultado.push(
        `✓ Playlist "${playlistSalva.nome}" criada na sua conta Spotify com ${resultado.faixasAdicionadas} faixa(s) e vinculada!`
      );
    } else if (resultado.aviso) {
      notasResultado.push(resultado.aviso);
    }
  }

  return { notasResultado, playlistsCriadas };
}
