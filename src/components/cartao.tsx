import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type NomeIcone = ComponentProps<typeof Ionicons>['name'];

export function Cartao({
  children,
  style,
}: {
  children: ReactNode;
  style?: ViewStyle;
  /** Mantida opcional para compatibilidade; sem bordas laterais grossas */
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
  emCartao = false,
}: {
  icone: NomeIcone;
  titulo: string;
  texto: string;
  emCartao?: boolean;
}) {
  const tema = useTheme();
  const corpo = (
    <View style={styles.vazio}>
      <View style={[styles.circuloIcone, { backgroundColor: tema.backgroundSelected }]}>
        <Ionicons name={icone} size={22} color={tema.textSecondary} />
      </View>
      <ThemedText type="smallBold" style={styles.centro}>
        {titulo}
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.centro}>
        {texto}
      </ThemedText>
    </View>
  );

  return emCartao ? <Cartao>{corpo}</Cartao> : corpo;
}

type BotaoProps = {
  rotulo: string;
  onPress: () => void;
  variante?: 'primario' | 'secundario' | 'ghost';
  icone?: NomeIcone;
  desabilitado?: boolean;
  accessibilityLabel?: string;
};

export function Botao({
  rotulo,
  onPress,
  variante = 'primario',
  icone,
  desabilitado,
  accessibilityLabel,
}: BotaoProps) {
  const tema = useTheme();
  const primario = variante === 'primario';
  const ghost = variante === 'ghost';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? rotulo}
      accessibilityState={{ disabled: Boolean(desabilitado) }}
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
          color={primario ? tema.onAccent : ghost ? tema.textSecondary : tema.text}
        />
      ) : null}
      <ThemedText
        type="smallBold"
        numberOfLines={1}
        style={{
          color: primario ? tema.onAccent : ghost ? tema.textSecondary : tema.text,
        }}>
        {rotulo}
      </ThemedText>
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({
  opcoes,
  valor,
  aoMudar,
}: {
  opcoes: readonly { id: T; rotulo: string }[];
  valor: T;
  aoMudar: (id: T) => void;
}) {
  const tema = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.segContainer,
        { backgroundColor: tema.backgroundElement, borderColor: tema.border },
      ]}>
      {opcoes.map((op) => {
        const ativo = op.id === valor;
        return (
          <Pressable
            key={op.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: ativo }}
            onPress={() => aoMudar(op.id)}
            style={({ pressed }) => [
              styles.segItem,
              ativo && { backgroundColor: tema.backgroundSelected },
              pressed && !ativo && { opacity: 0.75 },
            ]}>
            <ThemedText
              type="caption"
              numberOfLines={1}
              style={{
                color: ativo ? tema.text : tema.textSecondary,
                fontWeight: ativo ? '600' : '500',
              }}>
              {op.rotulo}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StatusBanner({
  mensagem,
  tipo = 'sucesso',
}: {
  mensagem: string;
  tipo?: 'sucesso' | 'erro' | 'info';
}) {
  const tema = useTheme();
  const cor =
    tipo === 'erro' ? tema.erro : tipo === 'info' ? tema.accentText : tema.corpo;
  const icone: NomeIcone =
    tipo === 'erro'
      ? 'alert-circle-outline'
      : tipo === 'info'
        ? 'information-circle-outline'
        : 'checkmark-circle-outline';

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        {
          backgroundColor: tipo === 'erro' ? tema.erroSoft : tema.backgroundElement,
          borderColor: tipo === 'erro' ? tema.erro : tema.border,
        },
      ]}>
      <Ionicons name={icone} size={17} color={cor} />
      <ThemedText type="small" style={[styles.flex1, { color: tipo === 'erro' ? tema.erro : tema.text }]}>
        {mensagem}
      </ThemedText>
    </View>
  );
}

export function GrupoLista({
  titulo,
  children,
}: {
  titulo?: string;
  children: ReactNode;
}) {
  const tema = useTheme();
  return (
    <View style={styles.grupoWrap}>
      {titulo ? (
        <ThemedText type="sectionLabel" themeColor="textSecondary" style={styles.grupoTitulo}>
          {titulo}
        </ThemedText>
      ) : null}
      <View
        style={[
          styles.grupoBox,
          { backgroundColor: tema.backgroundElement, borderColor: tema.border },
        ]}>
        {children}
      </View>
    </View>
  );
}

export function LinhaGrupo({
  icone,
  corIcone,
  titulo,
  subtitulo,
  valorDireita,
  direita,
  onPress,
  semDivisor = false,
  destrutivo = false,
}: {
  icone?: NomeIcone;
  corIcone?: string;
  titulo: string;
  subtitulo?: string;
  valorDireita?: string;
  direita?: ReactNode;
  onPress?: () => void;
  semDivisor?: boolean;
  destrutivo?: boolean;
}) {
  const tema = useTheme();
  const corTexto = destrutivo ? tema.erro : tema.text;

  const conteudo = (
    <View
      style={[
        styles.linhaGrupo,
        !semDivisor && { borderBottomWidth: 1, borderBottomColor: tema.border },
      ]}>
      {icone ? (
        <Ionicons name={icone} size={19} color={corIcone ?? (destrutivo ? tema.erro : tema.textSecondary)} />
      ) : null}
      <View style={styles.flex1}>
        <ThemedText type="smallBold" style={{ color: corTexto }}>
          {titulo}
        </ThemedText>
        {subtitulo ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {subtitulo}
          </ThemedText>
        ) : null}
      </View>
      {valorDireita ? (
        <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1} style={styles.valorDir}>
          {valorDireita}
        </ThemedText>
      ) : null}
      {direita}
      {onPress && !direita ? (
        <Ionicons name="chevron-forward" size={16} color={tema.textSecondary} />
      ) : null}
    </View>
  );

  if (!onPress) return conteudo;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      onPress={onPress}
      style={({ pressed }) => [pressed && { backgroundColor: tema.backgroundSelected }]}>
      {conteudo}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  cartao: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.md,
  },
  vazio: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four, paddingHorizontal: Spacing.three },
  circuloIcone: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  centro: { textAlign: 'center' },
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.md,
  },
  segContainer: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  segItem: {
    flex: 1,
    minHeight: 40,
    paddingVertical: 8,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  grupoWrap: { gap: Spacing.two },
  grupoTitulo: { paddingHorizontal: Spacing.one },
  grupoBox: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  linhaGrupo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 48,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.three,
  },
  valorDir: { maxWidth: 130 },
});
