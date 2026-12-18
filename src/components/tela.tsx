import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  titulo: string;
  subtitulo?: string;
  acaoDireita?: ReactNode;
  modal?: boolean;
  comTeclado?: boolean;
  children?: ReactNode;
};

/** Estrutura padrão das telas: fundo escuro calmo + cabeçalho compacto responsivo */
export function Tela({
  titulo,
  subtitulo,
  acaoDireita,
  modal = false,
  comTeclado = false,
  children,
}: Props) {
  const tema = useTheme();
  const insets = useSafeAreaInsets();
  const paddingBottom = modal
    ? Math.max(Spacing.four, insets.bottom + Spacing.three)
    : Math.max(BottomTabInset, insets.bottom + 64) + Spacing.four;

  const scroll = (
    <ScrollView
      contentContainerStyle={[styles.conteudo, { paddingBottom }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}>
      <View style={styles.cabecalho}>
        <View style={styles.linhaTopo}>
          <ThemedText type="pageTitle" style={styles.titulo} numberOfLines={2}>
            {titulo}
          </ThemedText>
          {acaoDireita ? <View style={styles.acaoDireita}>{acaoDireita}</View> : null}
        </View>
        {subtitulo ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {subtitulo}
          </ThemedText>
        ) : null}
      </View>
      {children}
    </ScrollView>
  );

  return (
    <SafeAreaView
      style={[styles.raiz, { backgroundColor: tema.background }]}
      edges={modal ? ['top', 'bottom'] : ['top']}>
      {comTeclado ? (
        <KeyboardAvoidingView
          style={styles.raiz}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          {scroll}
        </KeyboardAvoidingView>
      ) : (
        scroll
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  conteudo: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  cabecalho: { gap: 3, marginBottom: Spacing.half },
  linhaTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  titulo: { flex: 1, flexShrink: 1 },
  acaoDireita: { flexShrink: 0 },
});
