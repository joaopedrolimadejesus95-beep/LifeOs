import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { abrirPlaylistSpotify, extrairRecursoSpotify, playlistParaBloco } from '@/lib/spotify';
import { controlarPlayerSpotify, tocarPlaylistSpotifyApi } from '@/lib/spotifyAuth';
import { useRotina } from '@/stores/rotina';

/** Timer calmo: barra suave sem segundos correndo, com nota rápida de onde parou */
export default function FocoScreen() {
  const tema = useTheme();
  const { blocoId } = useLocalSearchParams<{ blocoId?: string }>();
  const { diaAtual, integracoes, concluirBloco, salvarNotaBloco } = useRotina();

  const bloco = diaAtual?.blocos.find((b) => b.id === blocoId);
  const duracaoMin = bloco?.duracao_min && bloco.duracao_min > 0 ? bloco.duracao_min : 25;
  const titulo = bloco?.titulo ?? 'Sessão de foco';
  const tipoRotulo = bloco ? `BLOCO DE ${bloco.tipo.toUpperCase()}` : 'BLOCO DE FOCO';

  const [rodando, setRodando] = useState(false);
  const [decorrido, setDecorrido] = useState(0); // segundos
  const [nota, setNota] = useState(bloco?.nota ?? '');
  const [playerAtivo, setPlayerAtivo] = useState(false);
  const inicioSessaoMs = useRef<number | null>(null);
  const acumuladoAntesSeg = useRef(0);

  // Usa Date.now() para o tempo continuar correto mesmo se a tela do Android apagar
  useEffect(() => {
    if (!rodando) {
      if (inicioSessaoMs.current !== null) {
        acumuladoAntesSeg.current += Math.floor((Date.now() - inicioSessaoMs.current) / 1000);
        inicioSessaoMs.current = null;
      }
      return;
    }

    inicioSessaoMs.current = Date.now();
    const totalSeg = duracaoMin * 60;
    const atualizar = () => {
      const emCurso = inicioSessaoMs.current
        ? Math.floor((Date.now() - inicioSessaoMs.current) / 1000)
        : 0;
      setDecorrido(Math.min(totalSeg, acumuladoAntesSeg.current + emCurso));
    };

    atualizar();
    const id = setInterval(atualizar, 1000);
    const tocarSpotify = async () => {
    const tipo = bloco?.tipo ?? 'estudo';
    const versao = bloco?.versao ?? 'completa';
    const url = playlistParaBloco(tipo, integracoes.spotify, versao);
    const recurso = extrairRecursoSpotify(url);
    if (recurso) {
      const tocouViaApi = await tocarPlaylistSpotifyApi(recurso.uri);
      if (tocouViaApi) {
        setPlayerAtivo(true);
        return;
      }
    }
    await abrirPlaylistSpotify(tipo, integracoes.spotify, versao);
  };

  return () => clearInterval(id);
  }, [rodando, duracaoMin]);

  const progresso = decorrido / (duracaoMin * 60);
  const minutosRestantes = Math.max(1, Math.ceil(duracaoMin - decorrido / 60));

  const finalizarBloco = () => {
    if (bloco) {
      if (nota.trim()) salvarNotaBloco(bloco.id, nota.trim());
      concluirBloco(bloco.id);
    }
    router.back();
  };

  const voltar = () => {
    if (bloco && nota.trim() !== (bloco.nota ?? '')) {
      salvarNotaBloco(bloco.id, nota.trim());
    }
    router.back();
  };

  const tocarSpotify = async () => {
    const tipo = bloco?.tipo ?? 'estudo';
    const versao = bloco?.versao ?? 'completa';
    const url = playlistParaBloco(tipo, integracoes.spotify, versao);
    const recurso = extrairRecursoSpotify(url);
    if (recurso) {
      const tocouViaApi = await tocarPlaylistSpotifyApi(recurso.uri);
      if (tocouViaApi) {
        setPlayerAtivo(true);
        return;
      }
    }
    await abrirPlaylistSpotify(tipo, integracoes.spotify, versao);
  };

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.centro}>
          <ThemedText type="small" themeColor="textSecondary">
            {tipoRotulo}
          </ThemedText>
          <ThemedText style={styles.objetivo}>{titulo}</ThemedText>

          <View style={[styles.trilho, { backgroundColor: tema.backgroundSelected }]}>
            <View
              style={[
                styles.preenchimento,
                {
                  backgroundColor: bloco?.tipo === 'treino' ? tema.corpo : tema.foco,
                  width: `${progresso * 100}%`,
                },
              ]}
            />
          </View>
          <ThemedText themeColor="textSecondary">
            {progresso >= 1 ? 'Bloco concluído 🎉' : `cerca de ${minutosRestantes} min`}
          </ThemedText>

          <TextInput
            value={nota}
            onChangeText={setNota}
            placeholder="Nota rápida: onde parei ou como foi..."
            placeholderTextColor={tema.textSecondary}
            multiline
            style={[
              styles.nota,
              {
                backgroundColor: tema.backgroundElement,
                color: tema.text,
                borderColor: tema.backgroundSelected,
              },
            ]}
          />
        </View>

        <View style={styles.acoes}>
          <Botao rotulo={rodando ? 'Pausar' : 'Começar'} onPress={() => setRodando((r) => !r)} />
          <Botao
            rotulo="🎵 Tocar playlist no Spotify"
            variante="secundario"
            onPress={() => void tocarSpotify()}
          />
          {playerAtivo ? (
            <View style={styles.linhaPlayer}>
              <View style={styles.flex1}>
                <Botao
                  rotulo="⏸ Pausar som"
                  variante="secundario"
                  onPress={() => void controlarPlayerSpotify('pause')}
                />
              </View>
              <View style={styles.flex1}>
                <Botao
                  rotulo="⏭ Próxima"
                  variante="secundario"
                  onPress={() => void controlarPlayerSpotify('next')}
                />
              </View>
            </View>
          ) : null}
          {bloco ? (
            <Botao rotulo="✓ Concluir bloco" variante="secundario" onPress={finalizarBloco} />
          ) : null}
          <Botao rotulo="Voltar" variante="secundario" onPress={voltar} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, padding: Spacing.four },
  flex1: { flex: 1, justifyContent: 'space-between' },
  centro: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.three },
  objetivo: { fontSize: 26, lineHeight: 32, fontWeight: 700, textAlign: 'center' },
  trilho: { width: '100%', height: 14, borderRadius: 7, overflow: 'hidden', marginTop: Spacing.two },
  preenchimento: { height: '100%', borderRadius: 7 },
  nota: {
    width: '100%',
    minHeight: 72,
    borderWidth: 1,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    fontSize: 15,
    marginTop: Spacing.three,
    textAlignVertical: 'top',
  },
  acoes: { gap: Spacing.two },
  linhaPlayer: { flexDirection: 'row', gap: Spacing.two },
});
