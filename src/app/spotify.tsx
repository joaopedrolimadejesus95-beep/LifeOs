import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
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
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top', 'bottom']}>
      <View style={styles.box}>
        <ActivityIndicator size="large" color={tema.corpo} />
        <ThemedText type="small" themeColor="textSecondary">
          Conectando ao Spotify...
        </ThemedText>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  box: { alignItems: 'center', gap: Spacing.md },
});
