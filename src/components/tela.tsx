import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  titulo: string;
  subtitulo?: string;
  children?: ReactNode;
};

/** Estrutura padrão das telas: área segura + rolagem + cabeçalho */
export function Tela({ titulo, subtitulo, children }: Props) {
  const tema = useTheme();
  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.conteudo}>
        <View style={styles.cabecalho}>
          <ThemedText style={styles.titulo}>{titulo}</ThemedText>
          {subtitulo ? <ThemedText themeColor="textSecondary">{subtitulo}</ThemedText> : null}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  conteudo: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.five,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  cabecalho: { gap: Spacing.one, marginBottom: Spacing.two },
  titulo: { fontSize: 30, lineHeight: 36, fontWeight: 700 },
});
