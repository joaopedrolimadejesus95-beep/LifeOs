import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Cartao({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const tema = useTheme();
  return (
    <View style={[styles.cartao, { backgroundColor: tema.backgroundElement }, style]}>
      {children}
    </View>
  );
}

/** Estado vazio amigável: explica o que vai aparecer ali e em qual fase */
export function EstadoVazio({ emoji, titulo, texto }: { emoji: string; titulo: string; texto: string }) {
  return (
    <Cartao style={styles.vazio}>
      <ThemedText style={styles.emoji}>{emoji}</ThemedText>
      <ThemedText type="smallBold">{titulo}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centro}>
        {texto}
      </ThemedText>
    </Cartao>
  );
}

type BotaoProps = {
  rotulo: string;
  onPress: () => void;
  variante?: 'primario' | 'secundario';
  desabilitado?: boolean;
};

export function Botao({ rotulo, onPress, variante = 'primario', desabilitado }: BotaoProps) {
  const tema = useTheme();
  const primario = variante === 'primario';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={desabilitado}
      onPress={onPress}
      style={({ pressed }) => [
        styles.botao,
        { backgroundColor: primario ? tema.accent : tema.backgroundSelected },
        (pressed || desabilitado) && { opacity: 0.6 },
      ]}>
      <ThemedText type="smallBold" style={{ color: primario ? '#FFFFFF' : tema.text }}>
        {rotulo}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cartao: { borderRadius: Spacing.four, padding: Spacing.three, gap: Spacing.two },
  vazio: { alignItems: 'center', paddingVertical: Spacing.five },
  emoji: { fontSize: 36, lineHeight: 44 },
  centro: { textAlign: 'center' },
  botao: {
    borderRadius: Spacing.three,
    paddingVertical: 14,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
  },
});
