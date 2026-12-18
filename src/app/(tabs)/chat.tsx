import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao, Cartao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  aplicarAcoesChatAsync,
  enviarParaAssistente,
  geminiConfiguradoNoCliente,
  type AcaoChat,
  type MensagemHistoricoChat,
} from '@/lib/interpretadorChat';
import { lerConsentimentoLgpd } from '@/lib/lgpd';
import { abrirUrlSpotify, urlBuscaSpotify, type PlaylistGerada } from '@/lib/spotify';
import { useRotina } from '@/stores/rotina';

type Mensagem = {
  id: string;
  autor: 'usuario' | 'assistente';
  texto: string;
  acoes?: AcaoChat[];
  statusAcoes?: 'pendente' | 'aplicando' | 'confirmado' | 'descartado';
  notasResultado?: string[];
  playlistsCriadas?: PlaylistGerada[];
};

const MENSAGEM_INICIAL: Mensagem = {
  id: 'boas_vindas',
  autor: 'assistente',
  texto:
    'Posso montar ou alterar sua rotina, te ajudar a estudar no tempo que você tem hoje e criar playlists no Spotify para cada atividade. Sempre mostro um resumo antes de salvar.',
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
  const [entrada, setEntrada] = useState('');
  const [enviando, setEnviando] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [mensagens, setMensagens] = useState<Mensagem[]>([MENSAGEM_INICIAL]);
  const [iaAutorizada, setIaAutorizada] = useState(true);

  useFocusEffect(
    useCallback(() => {
      void lerConsentimentoLgpd().then((c) => {
        setIaAutorizada(c ? c.autorizouIa : true);
      });
    }, [])
  );

  const iaAtiva = geminiConfiguradoNoCliente() && iaAutorizada;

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
      setMensagens((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          autor: 'assistente',
          texto: resp.respostaTexto,
          acoes: resp.acoes,
          statusAcoes: resp.acoes.length > 0 ? 'pendente' : undefined,
        },
      ]);
    } finally {
      setEnviando(false);
    }
  };

  const confirmarAcoes = async (msgId: string, acoes: AcaoChat[]) => {
    setMensagens((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, statusAcoes: 'aplicando' } : m))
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
        prev.map((m) => (m.id === msgId ? { ...m, statusAcoes: 'pendente' } : m))
      );
    }
  };

  const descartarAcoes = (msgId: string) => {
    setMensagens((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, statusAcoes: 'descartado' } : m))
    );
  };

  const atalhos = temRotina ? ATALHOS_DIA : SUGESTOES_INICIAIS;

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.cabecalho}>
          <View style={styles.linhaCabecalho}>
            <View style={styles.tituloWrap}>
              <ThemedText style={styles.titulo}>Conversar</ThemedText>
              <View
                style={[
                  styles.seloIa,
                  {
                    backgroundColor: iaAtiva ? tema.accentSoft : tema.backgroundElement,
                    borderColor: tema.border,
                  },
                ]}>
                <Ionicons
                  name={iaAtiva ? 'sparkles' : 'flash-outline'}
                  size={12}
                  color={iaAtiva ? tema.accent : tema.textSecondary}
                />
                <ThemedText
                  type="small"
                  style={{ color: iaAtiva ? tema.accent : tema.textSecondary, fontSize: 12 }}>
                  {iaAtiva
                    ? 'Gemini conectado'
                    : iaAutorizada
                      ? 'Modo local'
                      : 'IA pausada (LGPD)'}
                </ThemedText>
              </View>
            </View>
            {mensagens.length > 1 ? (
              <Pressable onPress={() => setMensagens([MENSAGEM_INICIAL])} hitSlop={8}>
                <Ionicons name="refresh-outline" size={20} color={tema.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.lista}
          showsVerticalScrollIndicator={false}>
          {mensagens.length === 1 ? (
            <View style={styles.sugestoesBox}>
              {atalhos.map((sug) => (
                <Pressable
                  key={sug}
                  onPress={() => void enviar(sug)}
                  style={[
                    styles.sugestao,
                    { backgroundColor: tema.backgroundElement, borderColor: tema.border },
                  ]}>
                  <Ionicons name="sparkles-outline" size={14} color={tema.accent} />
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
                  <ThemedText style={ehUsuario ? { color: '#FFFFFF' } : undefined}>
                    {msg.texto}
                  </ThemedText>
                </View>

                {msg.acoes && msg.acoes.length > 0 ? (
                  <Cartao style={styles.cardPreview} corBordaLateral={tema.accent}>
                    {msg.acoes.map((a, idx) => (
                      <View key={idx} style={styles.itemAcao}>
                        <ThemedText type="smallBold">• {a.resumo}</ThemedText>
                        {a.tipo === 'criar_playlist_spotify' ? (
                          <View
                            style={[
                              styles.playlistBox,
                              { backgroundColor: tema.background, borderColor: tema.border },
                            ]}>
                            <View style={styles.playlistTopo}>
                              <Ionicons name="musical-notes" size={14} color={tema.corpo} />
                              <ThemedText type="smallBold" style={styles.flex1}>
                                {a.nome}
                              </ThemedText>
                              <ThemedText type="small" themeColor="textSecondary">
                                {ROTULO_ATIVIDADE[a.atividade]} · {a.estilo}
                              </ThemedText>
                            </View>
                            {a.faixas.slice(0, 10).map((f, fIdx) => (
                              <Pressable
                                key={`${f.titulo}_${fIdx}`}
                                onPress={() =>
                                  void abrirUrlSpotify(urlBuscaSpotify(`${f.titulo} ${f.artista}`))
                                }
                                style={styles.faixaLinha}>
                                <ThemedText type="small" themeColor="textSecondary">
                                  {fIdx + 1}. {f.titulo} — {f.artista}
                                </ThemedText>
                                <Ionicons
                                  name="open-outline"
                                  size={12}
                                  color={tema.textSecondary}
                                />
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    ))}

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
                        <ThemedText
                          type="smallBold"
                          style={{
                            color:
                              msg.statusAcoes === 'confirmado' ? tema.corpo : tema.textSecondary,
                          }}>
                          {msg.statusAcoes === 'confirmado' ? '✓ Aplicado' : 'Descartado'}
                        </ThemedText>
                        {msg.notasResultado?.map((nota, nIdx) => (
                          <ThemedText key={nIdx} type="small" themeColor="textSecondary">
                            {nota}
                          </ThemedText>
                        ))}
                        {msg.playlistsCriadas?.map((pl) => (
                          <View key={pl.id} style={styles.linhaBotoesPlaylist}>
                            <View style={styles.flex1}>
                              <Botao
                                icone="musical-notes"
                                rotulo={
                                  pl.criadaNoSpotify
                                    ? 'Abrir playlist no Spotify'
                                    : 'Buscar no Spotify'
                                }
                                onPress={() => void abrirUrlSpotify(pl.uri ?? pl.webUrl)}
                              />
                            </View>
                            {!pl.criadaNoSpotify ? (
                              <View style={styles.flex1}>
                                <Botao
                                  icone="link-outline"
                                  rotulo="Conectar Spotify"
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
                  { backgroundColor: tema.backgroundElement, borderColor: tema.border },
                ]}>
                <ThemedText themeColor="textSecondary">Pensando...</ThemedText>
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
            },
          ]}>
          <TextInput
            value={entrada}
            onChangeText={setEntrada}
            placeholder="Mude a rotina, peça ajuda nos estudos ou uma playlist..."
            placeholderTextColor={tema.textSecondary}
            onSubmitEditing={() => void enviar()}
            returnKeyType="send"
            style={[
              styles.input,
              { backgroundColor: tema.background, color: tema.text, borderColor: tema.border },
            ]}
          />
          <Pressable
            onPress={() => void enviar()}
            disabled={enviando}
            style={[styles.btnEnviar, { backgroundColor: tema.accent, opacity: enviando ? 0.6 : 1 }]}>
            <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
          </Pressable>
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
  linhaCabecalho: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tituloWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  titulo: { fontSize: 28, lineHeight: 34, fontWeight: 700, letterSpacing: -0.4 },
  seloIa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  lista: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  sugestoesBox: { gap: Spacing.two },
  sugestao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 14,
    borderWidth: 1,
  },
  bolhaWrap: { gap: Spacing.two },
  direita: { alignItems: 'flex-end' },
  esquerda: { alignItems: 'flex-start' },
  bolha: {
    maxWidth: '86%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  cardPreview: { width: '100%' },
  itemAcao: { gap: Spacing.one },
  playlistBox: {
    marginTop: Spacing.one,
    padding: Spacing.two,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  playlistTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  faixaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingVertical: 2,
  },
  linhaConfirmacao: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  resultadoWrap: { gap: Spacing.one, marginTop: Spacing.one },
  linhaBotoesPlaylist: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  barraEntrada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: BottomTabInset + Spacing.two,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  btnEnviar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
