import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useAuth, useLogado } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const iniciar = useAuth((s) => s.iniciar);
  const carregando = useAuth((s) => s.carregando);
  const logado = useLogado();
  const carregarRotina = useRotina((s) => s.carregar);
  const usuarioId = useAuth((s) => s.usuarioAtual?.id ?? 'convidado');

  useEffect(() => iniciar(), [iniciar]);
  useEffect(() => {
    void carregarRotina(usuarioId);
  }, [carregarRotina, usuarioId]);

  useEffect(() => {
    if (!carregando) SplashScreen.hideAsync();
  }, [carregando]);

  if (carregando) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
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
