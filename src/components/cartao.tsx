import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type NomeIcone = ComponentProps<typeof Ionicons>['name'];

export function Cartao({
  children,
  style,
  corBordaLateral,
}: {
  children: ReactNode;
  style?: ViewStyle;
  corBordaLateral?: string;
}) {
  const tema = useTheme();
  return (
    <View
      style={[
        styles.cartao,
        {
          backgroundColor: tema.backgroundElement,
          borderColor: tema.border,
          borderLeftColor: corBordaLateral ?? tema.border,
          borderLeftWidth: corBordaLateral ? 3 : 1,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function EstadoVazio({
  icone,
  titulo,
  texto,
}: {
  icone: NomeIcone;
  titulo: string;
  texto: string;
}) {
  const tema = useTheme();
  return (
    <Cartao style={styles.vazio}>
      <View style={[styles.circuloIcone, { backgroundColor: tema.accentSoft }]}>
        <Ionicons name={icone} size={24} color={tema.accent} />
      </View>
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
  variante?: 'primario' | 'secundario' | 'ghost';
  icone?: NomeIcone;
  desabilitado?: boolean;
};

export function Botao({
  rotulo,
  onPress,
  variante = 'primario',
  icone,
  desabilitado,
}: BotaoProps) {
  const tema = useTheme();
  const primario = variante === 'primario';
  const ghost = variante === 'ghost';

  return (
    <Pressable
      accessibilityRole="button"
      disabled={desabilitado}
      onPress={onPress}
      style={({ pressed }) => [
        styles.botao,
        {
          backgroundColor: primario
            ? tema.accent
            : ghost
              ? 'transparent'
              : tema.backgroundSelected,
          borderColor: primario || ghost ? 'transparent' : tema.border,
          borderWidth: primario || ghost ? 0 : 1,
        },
        (pressed || desabilitado) && { opacity: 0.65 },
      ]}>
      {icone ? (
        <Ionicons
          name={icone}
          size={17}
          color={primario ? '#FFFFFF' : tema.text}
          style={styles.iconeBotao}
        />
      ) : null}
      <ThemedText type="smallBold" style={{ color: primario ? '#FFFFFF' : tema.text }}>
        {rotulo}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cartao: {
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  vazio: { alignItems: 'center', paddingVertical: Spacing.five },
  circuloIcone: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  centro: { textAlign: 'center' },
  botao: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconeBotao: { marginRight: 6 },
});
