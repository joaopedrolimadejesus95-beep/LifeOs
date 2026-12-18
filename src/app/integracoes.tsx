import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Botao, Cartao, SegmentedControl, StatusBanner } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularSequencia } from '@/lib/evolucao';
import { importarIcalPorUrl, parsearIcal } from '@/lib/ical';
import { formatarJanelaTrabalho } from '@/lib/motor';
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

const ABAS_INT: readonly { id: AbaInt; rotulo: string }[] = [
  { id: 'estudos', rotulo: 'Estudos' },
  { id: 'spotify', rotulo: 'Spotify' },
  { id: 'email', rotulo: 'E-mail' },
];

type FeedbackStatus = { tipo: 'sucesso' | 'erro' | 'info'; texto: string } | null;

export default function IntegracoesScreen() {
  const tema = useTheme();
  const { integracoes, diaAtual, janelas, eventosXp, atualizarIntegracoes, importarEntregasIcal } =
    useRotina();

  const [abaInt, setAbaInt] = useState<AbaInt>('estudos');
  const [icalUrl, setIcalUrl] = useState(integracoes.moodleIcalUrl);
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

  const estiloInput = [
    styles.input,
    {
      backgroundColor: tema.background,
      color: tema.text,
      borderColor: tema.border,
    },
  ];

  const sincronizarIcal = async () => {
    const url = icalUrl.trim();
    atualizarIntegracoes({ moodleIcalUrl: url });
    if (!url) {
      setStatusIcal({ tipo: 'erro', texto: 'Cole o link .ics do seu Moodle ou Google Agenda.' });
      return;
    }
    setImportando(true);
    setStatusIcal(null);
    try {
      const eventos = await importarIcalPorUrl(url);
      const qtd = importarEntregasIcal(eventos);
      setStatusIcal({
        tipo: qtd > 0 ? 'sucesso' : 'info',
        texto:
          qtd > 0
            ? `${qtd} entrega(s) futura(s) importada(s) para sua rotina.`
            : 'Calendário lido, mas não havia entregas futuras novas.',
      });
    } catch (e) {
      setStatusIcal({
        tipo: 'erro',
        texto:
          e instanceof Error
            ? `${e.message} Se sua faculdade exigir login nesse link, use "Colar texto .ics".`
            : 'Não foi possível importar pelo link. Tente colar o conteúdo .ics abaixo.',
      });
    } finally {
      setImportando(false);
    }
  };

  const importarTextoColado = () => {
    const bruto = icalTexto.trim();
    if (!bruto.includes('BEGIN:VEVENT')) {
      setStatusIcal({
        tipo: 'erro',
        texto: 'Cole um arquivo .ics válido (ele precisa conter eventos BEGIN:VEVENT).',
      });
      return;
    }
    const eventos = parsearIcal(bruto);
    const qtd = importarEntregasIcal(eventos);
    setStatusIcal({
      tipo: qtd > 0 ? 'sucesso' : 'info',
      texto:
        qtd > 0
          ? `${qtd} entrega(s) futura(s) importada(s) do texto colado.`
          : 'Calendário lido, mas não havia entregas futuras novas.',
    });
    setIcalTexto('');
    setMostrarColarIcal(false);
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
    atualizarIntegracoes({
      emailResumo: {
        ativo: emailAtivo,
        horario: emailHorario.trim() || '07:30',
        destino: emailDestino.trim(),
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
          sequenciaDias: calcularSequencia(eventosXp ?? [], diaAtual?.data ?? ''),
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
          onPress={() => router.back()}
          style={styles.btnFechar}>
          <Ionicons name="close" size={24} color={tema.textSecondary} />
        </Pressable>
      }>
      <SegmentedControl opcoes={ABAS_INT} valor={abaInt} aoMudar={setAbaInt} />

      {/* Moodle & Classroom */}
      {abaInt === 'estudos' ? (
        <Cartao>
          <View style={styles.tituloSecao}>
            <Ionicons name="school-outline" size={18} color={tema.foco} />
            <ThemedText type="smallBold">Moodle & Google Classroom (.ics)</ThemedText>
          </View>
          <ThemedText type="caption" themeColor="textSecondary">
            • Moodle: Calendário → Exportar calendário → Obter URL.{'\n'}• Classroom: abra no Google
            Agenda → Configurações da agenda → Endereço secreto em iCal.
          </ThemedText>
          <TextInput
            value={icalUrl}
            onChangeText={setIcalUrl}
            placeholder="https://moodle.../calendar/export_execute.php?..."
            placeholderTextColor={tema.textSecondary}
            autoCapitalize="none"
            style={estiloInput}
          />
          <View style={styles.linha}>
            <View style={styles.flex1}>
              <Botao
                rotulo={importando ? 'Importando...' : 'Importar link'}
                desabilitado={importando}
                onPress={() => void sincronizarIcal()}
              />
            </View>
            <View style={styles.flex1}>
              <Botao
                rotulo={mostrarColarIcal ? 'Fechar' : 'Colar .ics'}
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
                placeholder="Cole aqui o conteúdo do arquivo .ics..."
                placeholderTextColor={tema.textSecondary}
                multiline
                style={[estiloInput, { minHeight: 90, textAlignVertical: 'top' }]}
              />
              <Botao rotulo="Importar texto colado" onPress={importarTextoColado} />
            </View>
          ) : null}
          {statusIcal ? <StatusBanner tipo={statusIcal.tipo} mensagem={statusIcal.texto} /> : null}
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
                onPress={() =>
                  void abrirPlaylistSpotify('estudo', {
                    playlistEstudo: playEstudo,
                    playlistTreino: playTreino,
                    playlistTreinoLeve: playTreinoLeve,
                  })
                }
              />
            </View>
          </View>
          <Botao
            rotulo="Testar treino"
            variante="secundario"
            onPress={() =>
              void abrirPlaylistSpotify('treino', {
                playlistEstudo: playEstudo,
                playlistTreino: playTreino,
                playlistTreinoLeve: playTreinoLeve,
              })
            }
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
                      onPress={() => setPlayEstudo(pl.webUrl)}
                      style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                      <ThemedText type="caption">Estudo</ThemedText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setPlayTreino(pl.webUrl)}
                      style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                      <ThemedText type="caption">Treino</ThemedText>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setPlayTreinoLeve(pl.webUrl)}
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
