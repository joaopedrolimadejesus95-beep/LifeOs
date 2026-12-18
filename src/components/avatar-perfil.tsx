import { Ionicons } from '@expo/vector-icons';
import { type ComponentProps, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { validarFotoPerfil } from '@/lib/fotoPerfil';

type NomeIcone = ComponentProps<typeof Ionicons>['name'];

const MAPA_LEGACY_EMOJI: Record<string, NomeIcone> = {
  '🚀': 'rocket-outline',
  '🔥': 'flame-outline',
  '📚': 'book-outline',
  '💪': 'barbell-outline',
  '🎯': 'compass-outline',
  '⚡': 'flash-outline',
  '🌿': 'leaf-outline',
  '🎧': 'headset-outline',
};

function resolverIcone(valor?: string | null): NomeIcone | null {
  const limpo = valor?.trim();
  if (!limpo) return null;
  if (MAPA_LEGACY_EMOJI[limpo]) return MAPA_LEGACY_EMOJI[limpo];
  if (/^[a-z0-9-]+$/i.test(limpo)) return limpo as NomeIcone;
  return null;
}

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
  foto,
  emoji,
  cor,
  tamanho = 48,
}: {
  nome?: string | null;
  foto?: string | null;
  emoji?: string | null;
  cor?: string | null;
  tamanho?: number;
}) {
  const tema = useTheme();
  const corFundo = cor || tema.accent;
  const icone = resolverIcone(emoji);
  const fonteSize = Math.round(tamanho * 0.36);
  const fotoValida = validarFotoPerfil(foto);
  const [erroFoto, setErroFoto] = useState(false);

  useEffect(() => {
    setErroFoto(false);
  }, [fotoValida]);

  const mostrarFoto = Boolean(fotoValida && !erroFoto);

  return (
    <View
      accessibilityLabel={`Avatar de ${nome || 'usuário'}`}
      style={[
        styles.circulo,
        {
          width: tamanho,
          height: tamanho,
          borderRadius: tamanho / 2,
          backgroundColor: corFundo,
          overflow: 'hidden',
        },
      ]}>
      {mostrarFoto ? (
        <Image
          source={{ uri: fotoValida }}
          onError={() => setErroFoto(true)}
          resizeMode="cover"
          style={{ width: tamanho, height: tamanho }}
        />
      ) : icone ? (
        <Ionicons name={icone} size={Math.round(tamanho * 0.48)} color={tema.onAccent} />
      ) : (
        <ThemedText
          style={{
            color: tema.onAccent,
            fontSize: fonteSize,
            lineHeight: fonteSize + 4,
            fontWeight: '700',
          }}>
          {iniciaisDe(nome)}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circulo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
