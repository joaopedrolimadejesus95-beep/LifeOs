import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

function iniciaisDe(nome?: string | null): string {
  const partes = (nome ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (partes.length === 0) return 'L';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export function AvatarPerfil({
  nome,
  emoji,
  cor,
  tamanho = 48,
}: {
  nome?: string | null;
  emoji?: string | null;
  cor?: string | null;
  tamanho?: number;
}) {
  const tema = useTheme();
  const corFundo = cor || tema.accent;
  const texto = emoji?.trim() ? emoji.trim() : iniciaisDe(nome);
  const fonteSize = emoji?.trim() ? Math.round(tamanho * 0.48) : Math.round(tamanho * 0.36);

  return (
    <View
      style={[
        styles.circulo,
        {
          width: tamanho,
          height: tamanho,
          borderRadius: tamanho / 2,
          backgroundColor: corFundo,
        },
      ]}>
      <ThemedText
        style={{
          color: '#FFFFFF',
          fontSize: fonteSize,
          lineHeight: fonteSize + 4,
          fontWeight: '700',
        }}>
        {texto}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  circulo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
