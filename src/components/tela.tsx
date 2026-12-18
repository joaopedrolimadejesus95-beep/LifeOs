import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  titulo: string;
  subtitulo?: string;
  acaoDireita?: ReactNode;
  children?: ReactNode;
};

/** Estrutura padrão das telas: fundo escuro calmo + cabeçalho compacto */
export function Tela({ titulo, subtitulo, acaoDireita, children }: Props) {
  const tema = useTheme();
  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.conteudo} showsVerticalScrollIndicator={false}>
        <View style={styles.cabecalho}>
          <View style={styles.linhaTopo}>
            <ThemedText style={styles.titulo}>{titulo}</ThemedText>
            {acaoDireita}
          </View>
          {subtitulo ? (
            <ThemedText type="small" themeColor="textSecondary">
              {subtitulo}
            </ThemedText>
          ) : null}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  conteudo: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.five,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  cabecalho: { gap: 2, marginBottom: Spacing.one },
  linhaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  titulo: { fontSize: 28, lineHeight: 34, fontWeight: 700, letterSpacing: -0.4 },
});
