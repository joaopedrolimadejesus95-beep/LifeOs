import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Botao, Cartao, SegmentedControl, StatusBanner } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularSequencia } from '@/lib/evolucao';
import {
  detectarUrlMoodleExportacao,
  ehErroBloqueioNavegador,
  importarIcalPorUrl,
  normalizarUrlIcal,
  parsearIcal,
} from '@/lib/ical';
import { dataLocalISO, formatarJanelaTrabalho } from '@/lib/motor';
import { abrirPlaylistSpotify, extrairRecursoSpotify } from '@/lib/spotify';
import {
  conectarSpotifyPKCE,
  desconectarSpotify,
  lerTokenSpotify,
  listarMinhasPlaylistsSpotify,
  obterRedirectUriSpotify,
  spotifyOAuthConfigurado,
  type SpotifyPlaylistResumo,
} from '@/lib/spotifyAuth';
import { supabase, supabaseConfigurado } from '@/lib/supabase';
import { useRotina } from '@/stores/rotina';
import { ROTULO_MODO } from '@/types/dominio';

type AbaInt = 'estudos' | 'spotify' | 'email';
type PlataformaEstudo = 'moodle' | 'classroom';

const ABAS_INT: readonly { id: AbaInt; rotulo: string }[] = [
  { id: 'estudos', rotulo: 'Estudos' },
  { id: 'spotify', rotulo: 'Spotify' },
  { id: 'email', rotulo: 'E-mail' },
];

const PLATAFORMAS_ESTUDO: readonly { id: PlataformaEstudo; rotulo: string }[] = [
  { id: 'moodle', rotulo: 'Moodle' },
  { id: 'classroom', rotulo: 'Classroom' },
];

const GUIA_ESTUDO: Record<
  PlataformaEstudo,
  {
    titulo: string;
    resumo: string;
    passos: readonly string[];
    dica?: string;
    placeholder: string;
  }
> = {
  moodle: {
    titulo: 'Conectar Moodle',
    resumo: 'Importa provas, tarefas e prazos direto do calendário da sua faculdade.',
    passos: [
      'No Moodle, abra Calendário → Exportar calendário (ou cole o site do seu Moodle abaixo para abrir direto).',
      'Selecione "Todos os eventos" e o período ("Este mês" ou "60 dias seguintes").',
      'Toque em "Obter URL do calendário" e cole abaixo — ou clique em "Exportar" para baixar o arquivo .ics.',
    ],
    placeholder: 'https://ead.suafaculdade.edu.br/calendar/export_execute.php?...',
  },
  classroom: {
    titulo: 'Conectar Google Classroom',
    resumo: 'Cada turma do Classroom cria uma agenda no Google Agenda — funciona até em contas @aluno.',
    passos: [
      'Toque em "Google Agenda" abaixo com a mesma conta do Classroom.',
      'No menu à esquerda ("Minhas agendas"), clique na turma do Classroom ou na sua agenda principal.',
      'Em "Integrar agenda", copie o "Endereço secreto no formato iCal" e cole abaixo.',
    ],
    dica: 'Conta escolar bloqueou o link secreto? Na mesma tela do Google Agenda, clique em "Exportar agenda" ou abra o link no navegador para baixar o arquivo .ics.',
    placeholder: 'https://calendar.google.com/calendar/ical/.../basic.ics',
  },
};

type FeedbackStatus = {
  tipo: 'sucesso' | 'erro' | 'info';
  texto: string;
  oferecerDownloadUrl?: string;
} | null;

export default function IntegracoesScreen() {
  const tema = useTheme();
  const {
    usuarioIdAtivo,
    hidratado,
    nuvemVerificada,
    integracoes,
    entregas,
    diaAtual,
    janelas,
    eventosXp,
    atualizarIntegracoes,
    importarEntregasIcal,
  } = useRotina();

  const [abaInt, setAbaInt] = useState<AbaInt>('estudos');
  const [plataforma, setPlataforma] = useState<PlataformaEstudo>('moodle');
  const [moodleUrl, setMoodleUrl] = useState(integracoes.moodleIcalUrl);
  const [classroomUrl, setClassroomUrl] = useState(integracoes.classroomIcalUrl ?? '');
  const [icalTexto, setIcalTexto] = useState('');
  const [mostrarColarIcal, setMostrarColarIcal] = useState(false);
  const [statusIcal, setStatusIcal] = useState<FeedbackStatus>(null);
  const [importando, setImportando] = useState(false);

  const [playEstudo, setPlayEstudo] = useState(integracoes.spotify.playlistEstudo);
  const [playTreino, setPlayTreino] = useState(integracoes.spotify.playlistTreino);
  const [playTreinoLeve, setPlayTreinoLeve] = useState(integracoes.spotify.playlistTreinoLeve ?? '');
  const [spotifyConectado, setSpotifyConectado] = useState(false);
  const [conectandoSpotify, setConectandoSpotify] = useState(false);
  const [minhasPlaylists, setMinhasPlaylists] = useState<SpotifyPlaylistResumo[]>([]);
  const [playlistsBuscadas, setPlaylistsBuscadas] = useState(false);
  const [mostrarAvancadoSpotify, setMostrarAvancadoSpotify] = useState(false);
  const [statusSpotify, setStatusSpotify] = useState<FeedbackStatus>(null);

  useEffect(() => {
    void lerTokenSpotify().then((t) => setSpotifyConectado(Boolean(t)));
  }, []);

  const [emailDestino, setEmailDestino] = useState(integracoes.emailResumo.destino);
  const [emailHorario, setEmailHorario] = useState(integracoes.emailResumo.horario);
  const [emailAtivo, setEmailAtivo] = useState(integracoes.emailResumo.ativo);
  const [semanalAtivo, setSemanalAtivo] = useState(integracoes.emailResumo.semanalDomingo);
  const [statusEmail, setStatusEmail] = useState<FeedbackStatus>(null);
  const [enviandoEmail, setEnviandoEmail] = useState(false);

  // Sincroniza quando a store hidratar ou carregar da nuvem
  useEffect(() => {
    setMoodleUrl(integracoes.moodleIcalUrl);
    setClassroomUrl(integracoes.classroomIcalUrl ?? '');
    setPlayEstudo(integracoes.spotify.playlistEstudo);
    setPlayTreino(integracoes.spotify.playlistTreino);
    setPlayTreinoLeve(integracoes.spotify.playlistTreinoLeve ?? '');
    setEmailDestino(integracoes.emailResumo.destino);
    setEmailHorario(integracoes.emailResumo.horario);
    setEmailAtivo(integracoes.emailResumo.ativo);
    setSemanalAtivo(integracoes.emailResumo.semanalDomingo);
  }, [usuarioIdAtivo, hidratado, nuvemVerificada, integracoes]);

  const fecharTela = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const estiloInput = [
    styles.input,
    {
      backgroundColor: tema.background,
      color: tema.text,
      borderColor: tema.border,
    },
  ];

  const urlAtiva = plataforma === 'moodle' ? moodleUrl : classroomUrl;
  const definirUrlAtiva = (valor: string) => {
    if (plataforma === 'moodle') setMoodleUrl(valor);
    else setClassroomUrl(valor);
  };
  const atalhoExportacaoMoodle =
    plataforma === 'moodle' ? detectarUrlMoodleExportacao(moodleUrl) : null;
  const entregasPendentes = entregas.filter((e) => !e.concluida).length;

  const abrirExterno = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      setStatusIcal({
        tipo: 'erro',
        texto: 'Não foi possível abrir o link externo neste dispositivo.',
      });
    }
  };

  const colarDaAreaTransferencia = async () => {
    if (
      Platform.OS === 'web' &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.readText
    ) {
      try {
        const texto = await navigator.clipboard.readText();
        if (texto.trim()) {
          definirUrlAtiva(texto.trim());
          setStatusIcal({ tipo: 'info', texto: 'Link colado. Toque em "Sincronizar link".' });
          return;
        }
      } catch {
        // Navegador negou acesso automático à área de transferência
      }
    }
    setStatusIcal({
      tipo: 'info',
      texto: 'Toque no campo do link e use Colar (Ctrl+V / segurar o dedo).',
    });
  };

  const importarConteudoIcal = (bruto: string, origem: string) => {
    if (!bruto.includes('BEGIN:VCALENDAR') && !bruto.includes('BEGIN:VEVENT')) {
      setStatusIcal({
        tipo: 'erro',
        texto: 'Conteúdo inválido. Precisa ser um arquivo ou texto .ics de calendário.',
      });
      return false;
    }
    const eventos = parsearIcal(bruto);
    const qtd = importarEntregasIcal(eventos);
    setStatusIcal({
      tipo: qtd > 0 ? 'sucesso' : 'info',
      texto:
        qtd > 0
          ? `${qtd} entrega(s) futura(s) importada(s) ${origem}.`
          : 'Calendário lido, mas não havia entregas futuras novas.',
    });
    return true;
  };

  const escolherArquivoIcalWeb = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      setMostrarColarIcal(true);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ics,text/calendar';
    input.onchange = async () => {
      const arquivo = input.files?.[0];
      if (!arquivo) return;
      try {
        const conteudo = await arquivo.text();
        importarConteudoIcal(conteudo, `do arquivo "${arquivo.name}"`);
      } catch {
        setStatusIcal({ tipo: 'erro', texto: 'Não foi possível ler este arquivo .ics.' });
      }
    };
    input.click();
  };

  const sincronizarIcal = async () => {
    const url = urlAtiva.trim();
    if (plataforma === 'moodle') {
      atualizarIntegracoes({ moodleIcalUrl: url });
    } else {
      atualizarIntegracoes({ classroomIcalUrl: url });
    }

    if (!url) {
      setStatusIcal({
        tipo: 'erro',
        texto:
          plataforma === 'moodle'
            ? 'Cole o link .ics do Moodle ou envie o arquivo .ics.'
            : 'Cole o link iCal do Google Agenda ou envie o arquivo .ics.',
      });
      return;
    }

    if (plataforma === 'moodle' && atalhoExportacaoMoodle) {
      setStatusIcal({
        tipo: 'info',
        texto:
          'Esse parece ser o endereço principal do seu Moodle. Toque em "Abrir exportação do seu Moodle" para copiar o link .ics.',
      });
      return;
    }

    setImportando(true);
    setStatusIcal(null);
    try {
      const eventos = await importarIcalPorUrl(url);
      const qtd = importarEntregasIcal(eventos);
      const nomeFonte = plataforma === 'moodle' ? 'do Moodle' : 'do Classroom';
      setStatusIcal({
        tipo: qtd > 0 ? 'sucesso' : 'info',
        texto:
          qtd > 0
            ? `${qtd} entrega(s) futura(s) importada(s) ${nomeFonte}.`
            : 'Calendário lido, mas não havia entregas futuras novas.',
      });
    } catch (e) {
      const urlDownload = normalizarUrlIcal(url);
      if (ehErroBloqueioNavegador(e)) {
        setStatusIcal({
          tipo: 'erro',
          texto:
            'O navegador bloqueou a leitura direta deste link (CORS ou login obrigatório). Solução rápida: baixe o arquivo .ics pelo botão abaixo e envie aqui.',
          oferecerDownloadUrl: urlDownload,
        });
      } else {
        setStatusIcal({
          tipo: 'erro',
          texto:
            e instanceof Error
              ? `${e.message} Se exigir login, baixe o .ics ou use "Colar texto .ics".`
              : 'Não foi possível importar pelo link. Tente enviar o arquivo .ics abaixo.',
          oferecerDownloadUrl: urlDownload.startsWith('https://') ? urlDownload : undefined,
        });
      }
    } finally {
      setImportando(false);
    }
  };

  const importarTextoColado = () => {
    const ok = importarConteudoIcal(icalTexto.trim(), 'do texto colado');
    if (ok) {
      setIcalTexto('');
      setMostrarColarIcal(false);
    }
  };

  const salvarSpotify = () => {
    const campos = [
      { nome: 'Estudo', val: playEstudo },
      { nome: 'Treino', val: playTreino },
      ...(playTreinoLeve.trim() ? [{ nome: 'Treino Leve', val: playTreinoLeve }] : []),
    ];
    for (const c of campos) {
      if (c.val.trim() && !extrairRecursoSpotify(c.val)) {
        setStatusSpotify({
          tipo: 'erro',
          texto: `Link inválido em "${c.nome}". Cole um link ou URI do Spotify.`,
        });
        return;
      }
    }
    atualizarIntegracoes({
      spotify: {
        playlistEstudo: playEstudo.trim(),
        playlistTreino: playTreino.trim(),
        playlistTreinoLeve: playTreinoLeve.trim(),
      },
    });
    setStatusSpotify({
      tipo: 'sucesso',
      texto: 'Playlists salvas. Elas abrem direto da tela de Foco.',
    });
  };

  const conectarContaSpotify = async () => {
    if (conectandoSpotify) return;
    setConectandoSpotify(true);
    setStatusSpotify(null);
    try {
      await conectarSpotifyPKCE();
      setSpotifyConectado(true);
      const listas = await listarMinhasPlaylistsSpotify();
      setMinhasPlaylists(listas);
      setPlaylistsBuscadas(true);
      setStatusSpotify({
        tipo: 'sucesso',
        texto: `Conta conectada! ${listas.length} playlist(s) carregada(s).`,
      });
    } catch (e) {
      setStatusSpotify({
        tipo: 'erro',
        texto: e instanceof Error ? e.message : 'Falha ao conectar ao Spotify.',
      });
    } finally {
      setConectandoSpotify(false);
    }
  };

  const carregarPlaylistsConta = async () => {
    if (conectandoSpotify) return;
    setConectandoSpotify(true);
    setStatusSpotify(null);
    try {
      const listas = await listarMinhasPlaylistsSpotify();
      setMinhasPlaylists(listas);
      setPlaylistsBuscadas(true);
      if (listas.length === 0) {
        setStatusSpotify({ tipo: 'info', texto: 'Nenhuma playlist encontrada nesta conta.' });
      }
    } catch (e) {
      setStatusSpotify({
        tipo: 'erro',
        texto: e instanceof Error ? e.message : 'Não foi possível listar playlists.',
      });
    } finally {
      setConectandoSpotify(false);
    }
  };

  const salvarEmail = () => {
    const destino = emailDestino.trim();
    const horario = emailHorario.trim() || '07:30';
    if ((emailAtivo || semanalAtivo) && (!destino || !destino.includes('@') || !destino.includes('.'))) {
      setStatusEmail({
        tipo: 'erro',
        texto: 'Informe um endereço de e-mail válido para ativar os resumos.',
      });
      return;
    }
    const hm = horario.match(/^(\d{2}):(\d{2})$/);
    if (!hm || Number(hm[1]) > 23 || Number(hm[2]) > 59) {
      setStatusEmail({ tipo: 'erro', texto: 'Informe o horário no formato HH:MM (ex.: 07:30).' });
      return;
    }
    atualizarIntegracoes({
      emailResumo: {
        ativo: emailAtivo,
        horario,
        destino,
        semanalDomingo: semanalAtivo,
      },
    });
    setStatusEmail({ tipo: 'sucesso', texto: 'Preferências de resumo por e-mail salvas.' });
  };

  const enviarEmailTeste = async () => {
    const para = emailDestino.trim();
    if (!para || !para.includes('@')) {
      setStatusEmail({ tipo: 'erro', texto: 'Informe um endereço de e-mail válido antes de testar.' });
      return;
    }
    if (!supabaseConfigurado) {
      setStatusEmail({
        tipo: 'info',
        texto: 'Modo offline ativo: o envio real acontece após conectar na nuvem. Veja a prévia abaixo.',
      });
      return;
    }

    setEnviandoEmail(true);
    setStatusEmail(null);
    try {
      const { data: sessao } = await supabase.auth.getSession();
      if (!sessao.session) {
        setStatusEmail({
          tipo: 'erro',
          texto: 'Entre com sua conta (Google ou e-mail) para disparar o e-mail de teste.',
        });
        return;
      }
      const janelaHoje = janelas.find((j) => j.dia_semana === new Date().getDay());
      const { error } = await supabase.functions.invoke('enviar-resumo-email', {
        body: {
          para,
          tipo: 'diario',
          modo: ROTULO_MODO[diaAtual?.modo ?? 'padrao'],
          trabalhoResumo: formatarJanelaTrabalho(janelaHoje),
          blocos: (diaAtual?.blocos ?? []).map((b) => ({
            titulo: b.titulo,
            inicio: b.inicio,
            duracao_min: b.duracao_min,
          })),
          sequenciaDias: calcularSequencia(eventosXp ?? [], diaAtual?.data ?? dataLocalISO()),
        },
      });
      if (error) throw error;
      setStatusEmail({ tipo: 'sucesso', texto: `E-mail de teste enviado para ${para}.` });
    } catch {
      setStatusEmail({
        tipo: 'erro',
        texto: 'Não foi possível disparar agora. Verifique se a função de e-mail já foi publicada.',
      });
    } finally {
      setEnviandoEmail(false);
    }
  };

  const blocosHoje = diaAtual?.blocos ?? [];

  return (
    <Tela
      modal
      comTeclado
      titulo="Integrações"
      subtitulo="Moodle, Classroom, Spotify e e-mail"
      acaoDireita={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar integrações"
          onPress={fecharTela}
          style={styles.btnFechar}>
          <Ionicons name="close" size={24} color={tema.textSecondary} />
        </Pressable>
      }>
      <SegmentedControl opcoes={ABAS_INT} valor={abaInt} aoMudar={setAbaInt} />

      {/* Moodle & Classroom */}
      {abaInt === 'estudos' ? (
        <Cartao>
          <View style={styles.cabecalhoEstudo}>
            <View style={styles.tituloSecao}>
              <Ionicons name="school-outline" size={18} color={tema.foco} />
              <ThemedText type="smallBold">{GUIA_ESTUDO[plataforma].titulo}</ThemedText>
            </View>
            <ThemedText type="caption" themeColor="textSecondary">
              {entregasPendentes} entrega(s) pendente(s)
            </ThemedText>
          </View>

          <SegmentedControl
            opcoes={PLATAFORMAS_ESTUDO}
            valor={plataforma}
            aoMudar={(p) => {
              setPlataforma(p);
              setStatusIcal(null);
            }}
          />

          <ThemedText type="caption" themeColor="textSecondary">
            {GUIA_ESTUDO[plataforma].resumo}
          </ThemedText>

          {plataforma === 'classroom' ? (
            <View style={styles.linha}>
              <View style={styles.btnCol}>
                <Botao
                  icone="calendar-outline"
                  rotulo="Google Agenda"
                  variante="secundario"
                  onPress={() => void abrirExterno('https://calendar.google.com/calendar/u/0/r/settings')}
                />
              </View>
              <View style={styles.btnCol}>
                <Botao
                  icone="open-outline"
                  rotulo="Classroom"
                  variante="secundario"
                  onPress={() => void abrirExterno('https://classroom.google.com')}
                />
              </View>
            </View>
          ) : null}

          <View style={[styles.listaPassos, { borderColor: tema.border, backgroundColor: tema.background }]}>
            {GUIA_ESTUDO[plataforma].passos.map((textoPasso, idx) => (
              <View key={textoPasso} style={styles.passoItem}>
                <View style={[styles.passoNumero, { backgroundColor: tema.backgroundSelected }]}>
                  <ThemedText type="caption" style={{ color: tema.accentText, fontWeight: '700' }}>
                    {idx + 1}
                  </ThemedText>
                </View>
                <ThemedText type="caption" style={styles.flex1}>
                  {textoPasso}
                </ThemedText>
              </View>
            ))}
            {GUIA_ESTUDO[plataforma].dica ? (
              <View style={[styles.dicaBox, { borderTopColor: tema.border }]}>
                <Ionicons name="information-circle-outline" size={16} color={tema.accentText} />
                <ThemedText type="caption" themeColor="textSecondary" style={styles.flex1}>
                  {GUIA_ESTUDO[plataforma].dica}
                </ThemedText>
              </View>
            ) : null}
          </View>

          <View style={styles.campoLinkWrap}>
            <TextInput
              value={urlAtiva}
              onChangeText={definirUrlAtiva}
              placeholder={GUIA_ESTUDO[plataforma].placeholder}
              placeholderTextColor={tema.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[estiloInput, styles.inputComBotao]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Colar link"
              onPress={() => void colarDaAreaTransferencia()}
              style={[styles.btnColarInline, { borderColor: tema.border, backgroundColor: tema.backgroundSelected }]}>
              <Ionicons name="clipboard-outline" size={16} color={tema.text} />
              <ThemedText type="smallBold">Colar</ThemedText>
            </Pressable>
          </View>

          {atalhoExportacaoMoodle ? (
            <Botao
              icone="open-outline"
              rotulo="Abrir exportação do seu Moodle"
              variante="secundario"
              onPress={() => void abrirExterno(atalhoExportacaoMoodle)}
            />
          ) : null}

          <Botao
            icone="sync-outline"
            rotulo={
              importando
                ? 'Importando...'
                : plataforma === 'moodle'
                  ? 'Sincronizar Moodle'
                  : 'Sincronizar Classroom'
            }
            desabilitado={importando}
            onPress={() => void sincronizarIcal()}
          />

          <View style={styles.linha}>
            {Platform.OS === 'web' ? (
              <View style={styles.btnCol}>
                <Botao
                  icone="document-attach-outline"
                  rotulo="Arquivo .ics"
                  variante="secundario"
                  onPress={escolherArquivoIcalWeb}
                />
              </View>
            ) : null}
            <View style={styles.btnCol}>
              <Botao
                icone="code-slash-outline"
                rotulo={mostrarColarIcal ? 'Fechar texto' : 'Colar .ics'}
                variante="secundario"
                onPress={() => setMostrarColarIcal((v) => !v)}
              />
            </View>
          </View>

          {mostrarColarIcal ? (
            <View style={styles.blocoSub}>
              <TextInput
                value={icalTexto}
                onChangeText={setIcalTexto}
                placeholder="Abra o arquivo .ics no bloco de notas e cole o conteúdo aqui (BEGIN:VCALENDAR...)"
                placeholderTextColor={tema.textSecondary}
                multiline
                style={[estiloInput, { minHeight: 96, textAlignVertical: 'top' }]}
              />
              <Botao rotulo="Importar texto colado" onPress={importarTextoColado} />
            </View>
          ) : null}

          {statusIcal ? (
            <View style={styles.blocoSub}>
              <StatusBanner tipo={statusIcal.tipo} mensagem={statusIcal.texto} />
              {statusIcal.oferecerDownloadUrl ? (
                <Botao
                  icone="download-outline"
                  rotulo="Baixar arquivo .ics no navegador"
                  variante="secundario"
                  onPress={() => void abrirExterno(statusIcal.oferecerDownloadUrl!)}
                />
              ) : null}
            </View>
          ) : null}
        </Cartao>
      ) : null}

      {/* Spotify */}
      {abaInt === 'spotify' ? (
        <Cartao>
          <View style={styles.tituloSecao}>
            <Ionicons name="musical-notes-outline" size={18} color={tema.corpo} />
            <ThemedText type="smallBold">Spotify (trilha por contexto)</ThemedText>
          </View>

          <ThemedText type="caption" themeColor="textSecondary">
            Playlist para Estudo / Entregas
          </ThemedText>
          <TextInput
            value={playEstudo}
            onChangeText={setPlayEstudo}
            placeholder="https://open.spotify.com/playlist/..."
            placeholderTextColor={tema.textSecondary}
            autoCapitalize="none"
            style={estiloInput}
          />

          <ThemedText type="caption" themeColor="textSecondary">
            Playlist para Treino Completo
          </ThemedText>
          <TextInput
            value={playTreino}
            onChangeText={setPlayTreino}
            placeholder="https://open.spotify.com/playlist/..."
            placeholderTextColor={tema.textSecondary}
            autoCapitalize="none"
            style={estiloInput}
          />

          <ThemedText type="caption" themeColor="textSecondary">
            Playlist para Treino Leve (Reduzido / Sobrevivência)
          </ThemedText>
          <TextInput
            value={playTreinoLeve}
            onChangeText={setPlayTreinoLeve}
            placeholder="https://open.spotify.com/playlist/..."
            placeholderTextColor={tema.textSecondary}
            autoCapitalize="none"
            style={estiloInput}
          />

          <View style={styles.linha}>
            <View style={styles.btnCol}>
              <Botao rotulo="Salvar playlists" onPress={salvarSpotify} />
            </View>
            <View style={styles.btnCol}>
              <Botao
                rotulo="Testar estudo"
                variante="secundario"
                onPress={async () => {
                  const res = await abrirPlaylistSpotify('estudo', {
                    playlistEstudo: playEstudo,
                    playlistTreino: playTreino,
                    playlistTreinoLeve: playTreinoLeve,
                  });
                  if (!res.aberto) {
                    setStatusSpotify({
                      tipo: 'erro',
                      texto: 'Não foi possível abrir esta playlist. Verifique o link informado.',
                    });
                  }
                }}
              />
            </View>
          </View>
          <Botao
            rotulo="Testar treino"
            variante="secundario"
            onPress={async () => {
              const res = await abrirPlaylistSpotify('treino', {
                playlistEstudo: playEstudo,
                playlistTreino: playTreino,
                playlistTreinoLeve: playTreinoLeve,
              });
              if (!res.aberto) {
                setStatusSpotify({
                  tipo: 'erro',
                  texto: 'Não foi possível abrir esta playlist. Verifique o link informado.',
                });
              }
            }}
          />

          {spotifyOAuthConfigurado ? (
            <View style={[styles.divisorSecao, { borderTopColor: tema.border }]}>
              <View style={styles.linha}>
                <View style={styles.flex1}>
                  <Botao
                    rotulo={
                      conectandoSpotify
                        ? 'Conectando...'
                        : spotifyConectado
                          ? 'Minhas playlists'
                          : 'Conectar Spotify'
                    }
                    variante="secundario"
                    desabilitado={conectandoSpotify}
                    onPress={() =>
                      void (spotifyConectado ? carregarPlaylistsConta() : conectarContaSpotify())
                    }
                  />
                </View>
                {spotifyConectado ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Desconectar conta Spotify"
                    onPress={() => {
                      void desconectarSpotify();
                      setSpotifyConectado(false);
                      setMinhasPlaylists([]);
                      setPlaylistsBuscadas(false);
                    }}
                    style={[styles.btnDesconectar, { borderColor: tema.border }]}>
                    <ThemedText type="caption" themeColor="textSecondary">
                      Desconectar
                    </ThemedText>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={[styles.divisorSecao, { borderTopColor: tema.border }]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setMostrarAvancadoSpotify((v) => !v)}
                style={styles.linhaAvancado}>
                <ThemedText type="caption" themeColor="textSecondary" style={styles.flex1}>
                  Quer conectar sua conta para a IA criar playlists direto no seu perfil?
                </ThemedText>
                <Ionicons
                  name={mostrarAvancadoSpotify ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={tema.textSecondary}
                />
              </Pressable>
              {mostrarAvancadoSpotify ? (
                <ThemedText type="caption" themeColor="textSecondary">
                  Configuração avançada: crie um app em developer.spotify.com/dashboard, adicione a
                  Redirect URI {obterRedirectUriSpotify()} (e lifeos://spotify no celular) e defina
                  EXPO_PUBLIC_SPOTIFY_CLIENT_ID no .env.
                </ThemedText>
              ) : null}
            </View>
          )}

          {playlistsBuscadas && minhasPlaylists.length > 0 ? (
            <View style={[styles.divisorSecao, { borderTopColor: tema.border }]}>
              <ThemedText type="smallBold">Suas playlists (toque para vincular)</ThemedText>
              {minhasPlaylists.map((pl) => (
                <View
                  key={pl.id}
                  style={[styles.playlistItem, { borderBottomColor: tema.border }]}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {pl.name} ({pl.tracksTotal} faixas)
                  </ThemedText>
                  <View style={styles.linhaChips}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setPlayEstudo(pl.webUrl);
                        atualizarIntegracoes({
                          spotify: {
                            playlistEstudo: pl.webUrl,
                            playlistTreino: playTreino.trim(),
                            playlistTreinoLeve: playTreinoLeve.trim(),
                          },
                        });
                        setStatusSpotify({
                          tipo: 'sucesso',
                          texto: `"${pl.name}" vinculada para Estudos.`,
                        });
                      }}
                      style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                      <ThemedText type="caption">Estudo</ThemedText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setPlayTreino(pl.webUrl);
                        atualizarIntegracoes({
                          spotify: {
                            playlistEstudo: playEstudo.trim(),
                            playlistTreino: pl.webUrl,
                            playlistTreinoLeve: playTreinoLeve.trim(),
                          },
                        });
                        setStatusSpotify({
                          tipo: 'sucesso',
                          texto: `"${pl.name}" vinculada para Treinos.`,
                        });
                      }}
                      style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                      <ThemedText type="caption">Treino</ThemedText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setPlayTreinoLeve(pl.webUrl);
                        atualizarIntegracoes({
                          spotify: {
                            playlistEstudo: playEstudo.trim(),
                            playlistTreino: playTreino.trim(),
                            playlistTreinoLeve: pl.webUrl,
                          },
                        });
                        setStatusSpotify({
                          tipo: 'sucesso',
                          texto: `"${pl.name}" vinculada para Treino Leve.`,
                        });
                      }}
                      style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                      <ThemedText type="caption">Leve</ThemedText>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {statusSpotify ? (
            <StatusBanner tipo={statusSpotify.tipo} mensagem={statusSpotify.texto} />
          ) : null}
        </Cartao>
      ) : null}

      {/* E-mail diário */}
      {abaInt === 'email' ? (
        <Cartao>
          <View style={styles.tituloSecao}>
            <Ionicons name="mail-outline" size={18} color={tema.accentText} />
            <ThemedText type="smallBold">Resumo diário por e-mail</ThemedText>
          </View>
          <TextInput
            value={emailDestino}
            onChangeText={setEmailDestino}
            placeholder="seu-email@exemplo.com"
            placeholderTextColor={tema.textSecondary}
            keyboardType="email-address"
            autoCapitalize="none"
            style={estiloInput}
          />

          <ThemedText type="caption" themeColor="textSecondary">
            Horário do resumo
          </ThemedText>
          <TextInput
            value={emailHorario}
            onChangeText={setEmailHorario}
            placeholder="07:30"
            placeholderTextColor={tema.textSecondary}
            style={estiloInput}
          />

          <View style={[styles.switchRow, { borderTopColor: tema.border }]}>
            <ThemedText type="small" style={styles.flex1}>
              Resumo diário pela manhã
            </ThemedText>
            <Switch
              value={emailAtivo}
              onValueChange={setEmailAtivo}
              trackColor={{ false: tema.backgroundSelected, true: tema.accent }}
              thumbColor={tema.onAccent}
            />
          </View>

          <View style={[styles.switchRow, { borderTopColor: tema.border }]}>
            <ThemedText type="small" style={styles.flex1}>
              Resumo semanal aos domingos
            </ThemedText>
            <Switch
              value={semanalAtivo}
              onValueChange={setSemanalAtivo}
              trackColor={{ false: tema.backgroundSelected, true: tema.accent }}
              thumbColor={tema.onAccent}
            />
          </View>

          <View style={styles.linha}>
            <View style={styles.flex1}>
              <Botao rotulo="Salvar" onPress={salvarEmail} />
            </View>
            <View style={styles.flex1}>
              <Botao
                rotulo={enviandoEmail ? 'Enviando...' : 'Enviar teste'}
                variante="secundario"
                desabilitado={enviandoEmail}
                onPress={() => void enviarEmailTeste()}
              />
            </View>
          </View>

          {statusEmail ? <StatusBanner tipo={statusEmail.tipo} mensagem={statusEmail.texto} /> : null}

          <View style={[styles.divisorSecao, { borderTopColor: tema.border }]}>
            <ThemedText type="smallBold">Prévia do briefing diário</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Bom dia! Modo sugerido hoje: {ROTULO_MODO[diaAtual?.modo ?? 'padrao']}.
            </ThemedText>
            {blocosHoje.length > 0 ? (
              blocosHoje.map((b) => (
                <ThemedText key={b.id} type="caption">
                  • {b.inicio ? `${b.inicio} — ` : ''}
                  {b.titulo} ({b.duracao_min} min)
                </ThemedText>
              ))
            ) : (
              <ThemedText type="caption" themeColor="textSecondary">
                • Seus blocos do dia vão aparecer aqui automaticamente.
              </ThemedText>
            )}
          </View>
        </Cartao>
      ) : null}
    </Tela>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  btnFechar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tituloSecao: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  cabecalhoEstudo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  listaPassos: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.two,
  },
  passoItem: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  passoNumero: {
    width: 22,
    height: 22,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  dicaBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
    marginTop: 2,
  },
  campoLinkWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inputComBotao: { flex: 1 },
  btnColarInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  linha: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  btnCol: { flex: 1, minWidth: 136 },
  blocoSub: { gap: Spacing.two },
  divisorSecao: { borderTopWidth: 1, paddingTop: Spacing.md, gap: Spacing.two },
  btnDesconectar: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  linhaAvancado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 40,
  },
  playlistItem: {
    borderBottomWidth: 1,
    paddingBottom: Spacing.two,
    gap: Spacing.two,
  },
  linhaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
    minHeight: 44,
  },
});
