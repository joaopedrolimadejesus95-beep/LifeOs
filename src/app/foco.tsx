import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const DURACAO_MIN = 25;

/** Prévia do timer calmo: barra suave, sem segundos correndo na tela */
export default function FocoScreen() {
  const tema = useTheme();
  const [rodando, setRodando] = useState(false);
  const [decorrido, setDecorrido] = useState(0); // segundos

  useEffect(() => {
    if (!rodando) return;
    const id = setInterval(() => setDecorrido((s) => Math.min(s + 1, DURACAO_MIN * 60)), 1000);
    return () => clearInterval(id);
  }, [rodando]);

  const progresso = decorrido / (DURACAO_MIN * 60);
  const minutosRestantes = Math.ceil(DURACAO_MIN - decorrido / 60);

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]}>
      <View style={styles.centro}>
        <ThemedText type="small" themeColor="textSecondary">
          BLOCO DE ESTUDO · PRÉVIA
        </ThemedText>
        <ThemedText style={styles.objetivo}>Revisar o capítulo 3</ThemedText>

        <View style={[styles.trilho, { backgroundColor: tema.backgroundSelected }]}>
          <View
            style={[styles.preenchimento, { backgroundColor: tema.foco, width: `${progresso * 100}%` }]}
          />
        </View>
        <ThemedText themeColor="textSecondary">
          {progresso >= 1 ? 'Bloco concluído 🎉' : `cerca de ${minutosRestantes} min`}
        </ThemedText>
      </View>

      <View style={styles.acoes}>
        <Botao rotulo={rodando ? 'Pausar' : 'Começar'} onPress={() => setRodando((r) => !r)} />
        <Botao rotulo="Voltar" variante="secundario" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, padding: Spacing.four, justifyContent: 'space-between' },
  centro: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.three },
  objetivo: { fontSize: 26, lineHeight: 32, fontWeight: 700, textAlign: 'center' },
  trilho: { width: '100%', height: 14, borderRadius: 7, overflow: 'hidden', marginTop: Spacing.four },
  preenchimento: { height: '100%', borderRadius: 7 },
  acoes: { gap: Spacing.two },
});
