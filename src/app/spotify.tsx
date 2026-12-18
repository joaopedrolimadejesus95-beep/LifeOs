import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

export default function SpotifyCallbackScreen() {
  const tema = useTheme();

  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    const timer = setTimeout(() => {
      router.replace('/integracoes');
    }, 600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={[styles.raiz, { backgroundColor: tema.background }]}>
      <ThemedText>Conectando ao Spotify...</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
