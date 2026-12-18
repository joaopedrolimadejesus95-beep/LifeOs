import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth, useLogado } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';
import { usePreferenciaTema } from '@/stores/tema';

void SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const tema = Colors[colorScheme];
  const carregarTema = usePreferenciaTema((s) => s.carregar);
  const iniciar = useAuth((s) => s.iniciar);
  const carregando = useAuth((s) => s.carregando);
  const logado = useLogado();
  const carregarRotina = useRotina((s) => s.carregar);
  const usuarioId = useAuth((s) => s.usuarioAtual?.id ?? 'convidado');

  useEffect(() => {
    void carregarTema();
  }, [carregarTema]);
  useEffect(() => iniciar(), [iniciar]);
  useEffect(() => {
    void carregarRotina(usuarioId);
  }, [carregarRotina, usuarioId]);

  useEffect(() => {
    if (!carregando) {
      void SplashScreen.hideAsync().catch(() => {});
      return;
    }
    const timer = setTimeout(() => {
      void SplashScreen.hideAsync().catch(() => {});
    }, 3500);
    return () => clearTimeout(timer);
  }, [carregando]);

  if (carregando) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: tema.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <ActivityIndicator size="large" color={tema.accentText} />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={logado}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="cadastro-inicial" options={{ presentation: 'modal' }} />
            <Stack.Screen name="perfil" options={{ presentation: 'modal' }} />
            <Stack.Screen name="foco" options={{ presentation: 'modal' }} />
            <Stack.Screen name="integracoes" options={{ presentation: 'modal' }} />
            <Stack.Screen name="retrospectiva" options={{ presentation: 'modal' }} />
            <Stack.Screen name="spotify" />
          </Stack.Protected>
          <Stack.Protected guard={!logado}>
            <Stack.Screen name="login" />
          </Stack.Protected>
          <Stack.Screen name="auth" />
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
