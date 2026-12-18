import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/stores/auth';

export default function AuthCallbackScreen() {
  const tema = useTheme();
  const params = useLocalSearchParams<{
    code?: string;
    error?: string;
    error_description?: string;
  }>();
  const concluirOAuthCallback = useAuth((s) => s.concluirOAuthCallback);
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const processadoRef = useRef(false);

  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    if (processadoRef.current) return;
    processadoRef.current = true;

    const search =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : null;

    const erroUrl =
      params.error_description ||
      params.error ||
      search?.get('error_description') ||
      search?.get('error');

    if (erroUrl) {
      setErroLocal(erroUrl);
      return;
    }

    const code = params.code || search?.get('code');
    if (code) {
      void concluirOAuthCallback(code).then((ok) => {
        if (ok) {
          router.replace('/');
        } else {
          setErroLocal(useAuth.getState().erro || 'Não foi possível finalizar o login.');
        }
      });
      return;
    }

    const estado = useAuth.getState();
    router.replace(estado.sessao || estado.usuarioAtual ? '/' : '/login');
  }, [concluirOAuthCallback, params.code, params.error, params.error_description]);

  return (
    <View style={[styles.raiz, { backgroundColor: tema.background }]}>
      {erroLocal ? (
        <View style={styles.caixa}>
          <ThemedText type="smallBold" style={{ color: tema.consistencia }}>
            {erroLocal}
          </ThemedText>
          <Botao rotulo="Voltar para o login" onPress={() => router.replace('/login')} />
        </View>
      ) : (
        <ThemedText>Concluindo login...</ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  caixa: { gap: Spacing.three, maxWidth: 360, width: '100%' },
});
