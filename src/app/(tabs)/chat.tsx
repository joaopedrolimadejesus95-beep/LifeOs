import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Botao, Cartao, StatusBanner } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  aplicarAcoesChatAsync,
  enviarParaAssistente,
  geminiConfiguradoNoCliente,
  type AcaoChat,
  type MensagemHistoricoChat,
} from '@/lib/interpretadorChat';
import { lerConsentimentoLgpd } from '@/lib/lgpd';
import type { MotivoFallbackIa } from '@/lib/llmLocalLimitada';
import { abrirUrlSpotify, urlBuscaSpotify, type PlaylistGerada } from '@/lib/spotify';
import { podeChamarGemini } from '@/lib/travaIa';
import { useRotina } from '@/stores/rotina';

type Mensagem = {
  id: string;
  autor: 'usuario' | 'assistente';
  texto: string;
  origem?: 'gemini' | 'local';
  motivoFallback?: MotivoFallbackIa;
  acoes?: AcaoChat[];
  statusAcoes?: 'pendente' | 'aplicando' | 'confirmado' | 'descartado';
  erroAplicacao?: string;
  notasResultado?: string[];
  playlistsCriadas?: PlaylistGerada[];
};

const MENSAGEM_INICIAL: Mensagem = {
  id: 'boas_vindas',
  autor: 'assistente',
  texto:
    'Me conte o que precisa ajustar na rotina, peça ajuda para estudar hoje ou uma playlist no Spotify. Sempre mostro um resumo antes de salvar.',
};

const SUGESTOES_INICIAIS = [
  'Trabalho das 8h às 17h, levo 40 min de volta',
  'Quero treinar musculação 4x e estudar Cálculo II e Redes',
  'Cria uma playlist lo-fi para eu estudar hoje',
];

const ATALHOS_DIA = [
  'O que tenho hoje?',
  'Me ajuda a estudar o que tenho hoje',
  'Cria uma playlist pro meu treino de acordo com meu gosto',
  'Hoje saio às 19h30 e tô morto',
];

const ROTULO_ATIVIDADE: Record<'estudo' | 'treino' | 'treino_leve', string> = {
  estudo: 'Estudo',
  treino: 'Treino',
  treino_leve: 'Treino leve',
};

export default function ChatScreen() {
  const tema = useTheme();
  const insets = useSafeAreaInsets();
  const [entrada, setEntrada] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [tecladoVisivel, setTecladoVisivel] = useState(false);
  const [playlistsExpandidas, setPlaylistsExpandidas] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [mensagens, setMensagens] = useState<Mensagem[]>([MENSAGEM_INICIAL]);
  const [iaAutorizada, setIaAutorizada] = useState(true);
  const [estadoTrava, setEstadoTrava] = useState(() => podeChamarGemini());

  const atualizarTrava = useCallback(() => {
    setEstadoTrava(podeChamarGemini());
  }, []);

  useFocusEffect(
    useCallback(() => {
      atualizarTrava();
      void lerConsentimentoLgpd().then((c) => {
        setIaAutorizada(c ? c.autorizouIa : true);
      });
    }, [atualizarTrava])
  );

  useEffect(() => {
    const subShow = Keyboard.addListener('keyboardDidShow', () => setTecladoVisivel(true));
    const subHide = Keyboard.addListener('keyboardDidHide', () => setTecladoVisivel(false));
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const iaAtiva = geminiConfiguradoNoCliente() && iaAutorizada;
  const geminiEmPausa = iaAtiva && !estadoTrava.permitido && estadoTrava.motivo !== 'cooldown';
  const rotuloSelo = !iaAutorizada
    ? 'IA pausada'
    : !iaAtiva
      ? 'Local limitado'
      : geminiEmPausa
        ? `Local (${estadoTrava.esperarSeg ?? 60}s)`
        : 'Gemini · economia';
  const temRotina = useRotina(
    (s) => s.janelas.length > 0 || s.treinos.length > 0 || s.materias.length > 0
  );

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [mensagens.length, enviando]);

  const enviar = async (textoOpcional?: string) => {
    const texto = (textoOpcional ?? entrada).trim();
    if (!texto || enviando) return;

    const historico: MensagemHistoricoChat[] = mensagens
      .filter((m) => m.id !== 'boas_vindas')
      .slice(-8)
      .map((m) => ({ autor: m.autor, texto: m.texto }));

    const idUser = `u_${Date.now()}`;
    setMensagens((prev) => [...prev, { id: idUser, autor: 'usuario', texto }]);
    if (!textoOpcional) setEntrada('');
    setEnviando(true);

    try {
      const resp = await enviarParaAssistente(texto, historico);
      atualizarTrava();
      setMensagens((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          autor: 'assistente',
          texto: resp.respostaTexto,
          origem: resp.origem,
          motivoFallback: resp.motivoFallback,
          acoes: resp.acoes,
          statusAcoes: resp.acoes.length > 0 ? 'pendente' : undefined,
        },
      ]);
    } catch {
      atualizarTrava();
      setMensagens((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          autor: 'assistente',
          texto: 'Não consegui responder agora. Tente novamente em instantes.',
        },
      ]);
    } finally {
      setEnviando(false);
    }
  };

  const confirmarAcoes = async (msgId: string, acoes: AcaoChat[]) => {
    setMensagens((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, statusAcoes: 'aplicando', erroAplicacao: undefined } : m
      )
    );
    try {
      const resultado = await aplicarAcoesChatAsync(acoes);
      setMensagens((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                statusAcoes: 'confirmado',
                notasResultado: resultado.notasResultado,
                playlistsCriadas: resultado.playlistsCriadas,
              }
            : m
        )
      );
    } catch {
      setMensagens((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                statusAcoes: 'pendente',
                erroAplicacao: 'Não foi possível aplicar agora. Tente novamente.',
              }
            : m
        )
      );
    }
  };

  const descartarAcoes = (msgId: string) => {
    setMensagens((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, statusAcoes: 'descartado' } : m))
    );
  };

  const podeEnviar = entrada.trim().length > 0 && !enviando;
  const atalhos = temRotina ? ATALHOS_DIA : SUGESTOES_INICIAIS;
  const paddingBarraInferior = tecladoVisivel
    ? Spacing.two
    : Math.max(BottomTabInset, insets.bottom + 64) + Spacing.one;

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.cabecalho}>
          <View style={styles.linhaCabecalho}>
            <View style={styles.tituloWrap}>
              <ThemedText type="pageTitle">Conversar</ThemedText>
              <View
                style={[
                  styles.seloIa,
                  {
                    backgroundColor:
                      iaAtiva && !geminiEmPausa ? tema.accentSoft : tema.backgroundElement,
                    borderColor: geminiEmPausa ? tema.consistencia : tema.border,
                  },
                ]}>
                <Ionicons
                  name={iaAtiva && !geminiEmPausa ? 'sparkles' : 'flash-outline'}
                  size={12}
                  color={
                    geminiEmPausa
                      ? tema.consistencia
                      : iaAtiva
                        ? tema.accentText
                        : tema.textSecondary
                  }
                />
                <ThemedText
                  type="caption"
                  numberOfLines={1}
                  style={{
                    color: geminiEmPausa
                      ? tema.consistencia
                      : iaAtiva
                        ? tema.accentText
                        : tema.textSecondary,
                  }}>
                  {rotuloSelo}
                </ThemedText>
              </View>
            </View>
            {mensagens.length > 1 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Limpar conversa"
                onPress={() => setMensagens([MENSAGEM_INICIAL])}
                style={styles.btnIcone}>
                <Ionicons name="refresh-outline" size={20} color={tema.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.lista}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {mensagens.length === 1 ? (
            <View style={styles.sugestoesBox}>
              {atalhos.map((sug) => (
                <Pressable
                  key={sug}
                  accessibilityRole="button"
                  onPress={() => void enviar(sug)}
                  style={({ pressed }) => [
                    styles.sugestao,
                    { backgroundColor: tema.backgroundElement, borderColor: tema.border },
                    pressed && { backgroundColor: tema.backgroundSelected },
                  ]}>
                  <Ionicons name="sparkles-outline" size={15} color={tema.accentText} />
                  <ThemedText type="small" style={styles.flex1}>
                    {sug}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          ) : null}

          {mensagens.map((msg) => {
            const ehUsuario = msg.autor === 'usuario';
            return (
              <View
                key={msg.id}
                style={[styles.bolhaWrap, ehUsuario ? styles.direita : styles.esquerda]}>
                <View
                  style={[
                    styles.bolha,
                    {
                      backgroundColor: ehUsuario ? tema.accent : tema.backgroundElement,
                      borderColor: ehUsuario ? tema.accent : tema.border,
                    },
                  ]}>
                  <ThemedText style={ehUsuario ? { color: tema.onAccent } : undefined}>
                    {msg.texto}
                  </ThemedText>
                </View>

                {msg.acoes && msg.acoes.length > 0 ? (
                  <Cartao style={styles.cardPreview}>
                    {msg.acoes.map((a, idx) => {
                      const chaveExpandir = `${msg.id}_${idx}`;
                      const expandido = Boolean(playlistsExpandidas[chaveExpandir]);
                      const faixasVisiveis =
                        a.tipo === 'criar_playlist_spotify'
                          ? expandido
                            ? a.faixas.slice(0, 12)
                            : a.faixas.slice(0, 3)
                          : [];
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.itemAcao,
                            idx > 0 && { borderTopWidth: 1, borderTopColor: tema.border, paddingTop: Spacing.two },
                          ]}>
                          <ThemedText type="smallBold">{a.resumo}</ThemedText>
                          {a.tipo === 'criar_playlist_spotify' ? (
                            <View style={styles.playlistBox}>
                              <View style={styles.playlistTopo}>
                                <Ionicons name="musical-notes-outline" size={15} color={tema.corpo} />
                                <ThemedText type="smallBold" numberOfLines={1} style={styles.flex1}>
                                  {a.nome}
                                </ThemedText>
                                <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1} style={styles.estiloLabel}>
                                  {ROTULO_ATIVIDADE[a.atividade]} · {a.estilo}
                                </ThemedText>
                              </View>
                              {faixasVisiveis.map((f, fIdx) => (
                                <Pressable
                                  key={`${f.titulo}_${fIdx}`}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Buscar ${f.titulo} de ${f.artista} no Spotify`}
                                  onPress={() =>
                                    void abrirUrlSpotify(urlBuscaSpotify(`${f.titulo} ${f.artista}`))
                                  }
                                  style={styles.faixaLinha}>
                                  <ThemedText
                                    type="caption"
                                    themeColor="textSecondary"
                                    numberOfLines={1}
                                    style={styles.flex1}>
                                    {fIdx + 1}. {f.titulo} — {f.artista}
                                  </ThemedText>
                                  <Ionicons
                                    name="open-outline"
                                    size={14}
                                    color={tema.textSecondary}
                                  />
                                </Pressable>
                              ))}
                              {a.faixas.length > 3 ? (
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() =>
                                    setPlaylistsExpandidas((prev) => ({
                                      ...prev,
                                      [chaveExpandir]: !expandido,
                                    }))
                                  }
                                  style={styles.btnVerMais}>
                                  <ThemedText type="caption" style={{ color: tema.accentText, fontWeight: '600' }}>
                                    {expandido ? 'Mostrar menos' : `Ver todas (${a.faixas.length} faixas)`}
                                  </ThemedText>
                                </Pressable>
                              ) : null}
                            </View>
                          ) : null}
                        </View>
                      );
                    })}

                    {msg.erroAplicacao ? (
                      <StatusBanner tipo="erro" mensagem={msg.erroAplicacao} />
                    ) : null}

                    {msg.statusAcoes === 'pendente' || msg.statusAcoes === 'aplicando' ? (
                      <View style={styles.linhaConfirmacao}>
                        <View style={styles.flex1}>
                          <Botao
                            icone="checkmark"
                            rotulo={
                              msg.statusAcoes === 'aplicando' ? 'Aplicando...' : 'Confirmar'
                            }
                            desabilitado={msg.statusAcoes === 'aplicando'}
                            onPress={() => void confirmarAcoes(msg.id, msg.acoes!)}
                          />
                        </View>
                        <View style={styles.flex1}>
                          <Botao
                            rotulo="Descartar"
                            variante="secundario"
                            desabilitado={msg.statusAcoes === 'aplicando'}
                            onPress={() => descartarAcoes(msg.id)}
                          />
                        </View>
                      </View>
                    ) : (
                      <View style={styles.resultadoWrap}>
                        <View style={styles.statusLinha}>
                          <Ionicons
                            name={
                              msg.statusAcoes === 'confirmado'
                                ? 'checkmark-circle-outline'
                                : 'close-circle-outline'
                            }
                            size={16}
                            color={
                              msg.statusAcoes === 'confirmado' ? tema.corpo : tema.textSecondary
                            }
                          />
                          <ThemedText
                            type="smallBold"
                            style={{
                              color:
                                msg.statusAcoes === 'confirmado' ? tema.corpo : tema.textSecondary,
                            }}>
                            {msg.statusAcoes === 'confirmado' ? 'Aplicado' : 'Descartado'}
                          </ThemedText>
                        </View>
                        {msg.notasResultado?.map((nota, nIdx) => (
                          <ThemedText key={nIdx} type="caption" themeColor="textSecondary">
                            {nota}
                          </ThemedText>
                        ))}
                        {msg.playlistsCriadas?.map((pl) => (
                          <View key={pl.id} style={styles.linhaBotoesPlaylist}>
                            <View style={styles.btnCol}>
                              <Botao
                                icone="musical-notes"
                                rotulo={
                                  pl.criadaNoSpotify
                                    ? 'Abrir playlist'
                                    : 'Buscar no Spotify'
                                }
                                onPress={() => void abrirUrlSpotify(pl.uri ?? pl.webUrl)}
                              />
                            </View>
                            {!pl.criadaNoSpotify ? (
                              <View style={styles.btnCol}>
                                <Botao
                                  icone="link-outline"
                                  rotulo="Conectar"
                                  variante="secundario"
                                  onPress={() => router.push('/integracoes')}
                                />
                              </View>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    )}
                  </Cartao>
                ) : null}
              </View>
            );
          })}

          {enviando ? (
            <View style={[styles.bolhaWrap, styles.esquerda]}>
              <View
                style={[
                  styles.bolha,
                  styles.pensandoBox,
                  { backgroundColor: tema.backgroundElement, borderColor: tema.border },
                ]}>
                <ActivityIndicator size="small" color={tema.accentText} />
                <ThemedText type="small" themeColor="textSecondary">
                  Pensando...
                </ThemedText>
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.barraEntrada,
            {
              backgroundColor: tema.backgroundElement,
              borderTopColor: tema.border,
              paddingBottom: paddingBarraInferior,
            },
          ]}>
          <View style={styles.barraInner}>
            <TextInput
              value={entrada}
              onChangeText={setEntrada}
              placeholder="Mude a rotina, peça estudos ou playlist..."
              placeholderTextColor={tema.textSecondary}
              onSubmitEditing={() => void enviar()}
              returnKeyType="send"
              style={[
                styles.input,
                { backgroundColor: tema.background, color: tema.text, borderColor: tema.border },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar mensagem"
              accessibilityState={{ disabled: !podeEnviar }}
              onPress={() => void enviar()}
              disabled={!podeEnviar}
              style={[
                styles.btnEnviar,
                {
                  backgroundColor: podeEnviar ? tema.accent : tema.backgroundSelected,
                },
              ]}>
              <Ionicons
                name="arrow-up"
                size={18}
                color={podeEnviar ? tema.onAccent : tema.textSecondary}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  flex1: { flex: 1 },
  cabecalho: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  linhaCabecalho: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  tituloWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  btnIcone: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seloIa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  lista: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.four,
    gap: Spacing.md,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  sugestoesBox: { gap: Spacing.two },
  sugestao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 46,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  bolhaWrap: { gap: Spacing.two },
  direita: { alignItems: 'flex-end' },
  esquerda: { alignItems: 'flex-start' },
  bolha: {
    maxWidth: '88%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  pensandoBox: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  cardPreview: { width: '100%' },
  itemAcao: { gap: Spacing.two },
  playlistBox: { gap: 2 },
  playlistTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  estiloLabel: { maxWidth: 140 },
  faixaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 40,
    paddingVertical: 6,
  },
  btnVerMais: {
    minHeight: 40,
    justifyContent: 'center',
    paddingVertical: 6,
  },
  linhaConfirmacao: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  resultadoWrap: { gap: Spacing.two, marginTop: Spacing.one },
  statusLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linhaBotoesPlaylist: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  btnCol: { flex: 1, minWidth: 132 },
  barraEntrada: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: 1,
    alignItems: 'center',
  },
  barraInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
  },
  btnEnviar: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
