import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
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

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { abrirPlaylistSpotify, extrairRecursoSpotify, playlistParaBloco } from '@/lib/spotify';
import { controlarPlayerSpotify, tocarPlaylistSpotifyApi } from '@/lib/spotifyAuth';
import { useRotina } from '@/stores/rotina';

function formatarCronometro(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Modo foco imersivo (Linear / Structured): leitura limpa e poucos controles */
export default function FocoScreen() {
  const tema = useTheme();
  const { blocoId } = useLocalSearchParams<{ blocoId?: string }>();
  const { diaAtual, integracoes, concluirBloco, salvarNotaBloco } = useRotina();

  const bloco = diaAtual?.blocos.find((b) => b.id === blocoId);
  const duracaoMin = bloco?.duracao_min && bloco.duracao_min > 0 ? bloco.duracao_min : 25;
  const titulo = bloco?.titulo ?? 'Sessão de foco';
  const tipoRotulo = bloco ? `BLOCO DE ${bloco.tipo.toUpperCase()}` : 'BLOCO DE FOCO';

  const [rodando, setRodando] = useState(false);
  const [decorrido, setDecorrido] = useState(0);
  const [nota, setNota] = useState(bloco?.nota ?? '');
  const [playerAtivo, setPlayerAtivo] = useState(false);
  const inicioSessaoMs = useRef<number | null>(null);
  const acumuladoAntesSeg = useRef(0);
  const notaEditadaRef = useRef(false);
  const blocoIdAnteriorRef = useRef<string | undefined>(bloco?.id);

  useEffect(() => {
    if (bloco?.id !== blocoIdAnteriorRef.current) {
      blocoIdAnteriorRef.current = bloco?.id;
      notaEditadaRef.current = false;
      acumuladoAntesSeg.current = 0;
      inicioSessaoMs.current = null;
      setRodando(false);
      setDecorrido(0);
      setNota(bloco?.nota ?? '');
      return;
    }
    if (!notaEditadaRef.current && bloco?.nota !== undefined) {
      setNota(bloco.nota ?? '');
    }
  }, [bloco?.id, bloco?.nota]);

  // Usa Date.now() para o tempo continuar correto mesmo se a tela apagar
  useEffect(() => {
    if (!rodando) return;

    inicioSessaoMs.current = Date.now();
    const totalSeg = duracaoMin * 60;
    const atualizar = () => {
      const emCurso = inicioSessaoMs.current
        ? Math.floor((Date.now() - inicioSessaoMs.current) / 1000)
        : 0;
      const novo = Math.min(totalSeg, acumuladoAntesSeg.current + emCurso);
      setDecorrido(novo);
      if (novo >= totalSeg) {
        setRodando(false);
      }
    };

    atualizar();
    const id = setInterval(atualizar, 1000);
    return () => {
      clearInterval(id);
      if (inicioSessaoMs.current !== null) {
        acumuladoAntesSeg.current += Math.floor((Date.now() - inicioSessaoMs.current) / 1000);
        inicioSessaoMs.current = null;
      }
    };
  }, [rodando, duracaoMin]);

  const totalSeg = duracaoMin * 60;
  const progresso = Math.min(1, decorrido / totalSeg);
  const restanteSeg = Math.max(0, totalSeg - decorrido);

  const fecharTela = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const finalizarBloco = () => {
    if (bloco) {
      if (nota.trim() !== (bloco.nota ?? '')) salvarNotaBloco(bloco.id, nota.trim());
      concluirBloco(bloco.id);
    }
    fecharTela();
  };

  const voltar = () => {
    if (bloco && nota.trim() !== (bloco.nota ?? '')) {
      salvarNotaBloco(bloco.id, nota.trim());
    }
    fecharTela();
  };

  const tocarSpotify = async () => {
    const tipo = bloco?.tipo ?? 'estudo';
    const versao = bloco?.versao ?? 'completa';
    const url = playlistParaBloco(tipo, integracoes.spotify, versao);
    const recurso = extrairRecursoSpotify(url);
    if (recurso) {
      try {
        const tocouViaApi = await tocarPlaylistSpotifyApi(recurso.uri);
        if (tocouViaApi) {
          setPlayerAtivo(true);
          return;
        }
      } catch {
        // Faz fallback para abrir no app/web do Spotify
      }
    }
    await abrirPlaylistSpotify(tipo, integracoes.spotify, versao);
  };

  const controlarSom = async (acao: 'pause' | 'next') => {
    try {
      await controlarPlayerSpotify(acao);
    } catch {
      // Ignora erro transitório do player ativo
    }
  };

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.topo}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar modo foco"
            onPress={voltar}
            style={styles.btnTopo}>
            <Ionicons name="close" size={24} color={tema.textSecondary} />
          </Pressable>
          <ThemedText type="sectionLabel" themeColor="textSecondary">
            {tipoRotulo}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tocar trilha no Spotify"
            onPress={() => void tocarSpotify()}
            style={styles.btnTopo}>
            <Ionicons name="musical-notes-outline" size={21} color={tema.corpo} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollConteudo}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.centro}>
            <ThemedText type="pageTitle" style={styles.objetivo}>
              {titulo}
            </ThemedText>

            <ThemedText type="monoTime" style={styles.cronometro}>
              {progresso >= 1 ? '00:00' : formatarCronometro(restanteSeg)}
            </ThemedText>

            <View style={[styles.trilho, { backgroundColor: tema.backgroundSelected }]}>
              <View
                style={[
                  styles.preenchimento,
                  {
                    backgroundColor: bloco?.tipo === 'treino' ? tema.corpo : tema.foco,
                    width: `${Math.max(2, progresso * 100)}%`,
                  },
                ]}
              />
            </View>
            <ThemedText type="caption" themeColor="textSecondary">
              {progresso >= 1
                ? 'Bloco concluído'
                : `${duracaoMin} min planejados · toque no ícone musical para ouvir trilha`}
            </ThemedText>

            {playerAtivo ? (
              <View style={styles.linhaPlayer}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pausar Spotify"
                  onPress={() => void controlarSom('pause')}
                  style={[styles.btnPlayer, { backgroundColor: tema.backgroundElement, borderColor: tema.border }]}>
                  <Ionicons name="pause-outline" size={16} color={tema.text} />
                  <ThemedText type="caption">Pausar som</ThemedText>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Próxima faixa no Spotify"
                  onPress={() => void controlarSom('next')}
                  style={[styles.btnPlayer, { backgroundColor: tema.backgroundElement, borderColor: tema.border }]}>
                  <Ionicons name="play-skip-forward-outline" size={16} color={tema.text} />
                  <ThemedText type="caption">Próxima</ThemedText>
                </Pressable>
              </View>
            ) : null}

            <TextInput
              value={nota}
              onChangeText={(texto) => {
                notaEditadaRef.current = true;
                setNota(texto);
              }}
              placeholder="Nota rápida: onde parei..."
              placeholderTextColor={tema.textSecondary}
              multiline
              style={[
                styles.nota,
                {
                  backgroundColor: tema.backgroundElement,
                  color: tema.text,
                  borderColor: tema.border,
                },
              ]}
            />
          </View>
        </ScrollView>

        <View style={styles.acoes}>
          <Botao
            icone={rodando ? 'pause' : 'play'}
            rotulo={rodando ? 'Pausar' : 'Começar'}
            onPress={() => setRodando((r) => !r)}
          />
          {bloco ? (
            <Botao
              icone="checkmark"
              rotulo="Concluir bloco"
              variante="secundario"
              onPress={finalizarBloco}
            />
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  flex1: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
  },
  btnTopo: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollConteudo: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.four,
  },
  centro: { alignItems: 'center', gap: Spacing.md },
  objetivo: { textAlign: 'center' },
  cronometro: { fontSize: 44, lineHeight: 50, fontWeight: '700', letterSpacing: -1 },
  trilho: { width: '100%', height: 8, borderRadius: Radius.pill, overflow: 'hidden' },
  preenchimento: { height: '100%', borderRadius: Radius.pill },
  linhaPlayer: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  btnPlayer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  nota: {
    width: '100%',
    minHeight: 84,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    fontSize: 15,
    marginTop: Spacing.two,
    textAlignVertical: 'top',
  },
  acoes: { gap: Spacing.two, paddingTop: Spacing.two },
});
