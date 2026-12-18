import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabaseConfigurado } from '@/lib/supabase';
import { useAuth } from '@/stores/auth';

export default function LoginScreen() {
  const tema = useTheme();
  const { entrarComGoogle, entrarModoDemo, erro } = useAuth();

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]}>
      <View style={styles.marca}>
        <ThemedText style={styles.logo}>LifeOs</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centro}>
          Estudos e treinos que se adaptam ao seu trabalho e à sua energia.
        </ThemedText>
      </View>

      <View style={styles.acoes}>
        <Botao rotulo="Entrar com Google" onPress={entrarComGoogle} />
        <Botao rotulo="Explorar sem conta (demonstração)" variante="secundario" onPress={entrarModoDemo} />
        {!supabaseConfigurado ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centro}>
            Modo offline ativo: tudo fica salvo no seu aparelho até você conectar uma conta.
          </ThemedText>
        ) : null}
        {erro ? (
          <ThemedText type="small" style={[styles.centro, { color: tema.consistencia }]}>
            {erro}
          </ThemedText>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, padding: Spacing.four, justifyContent: 'space-between' },
  marca: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.three },
  logo: { fontSize: 48, lineHeight: 56, fontWeight: 800 },
  centro: { textAlign: 'center' },
  acoes: { gap: Spacing.two },
});
