import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/stores/auth';

export default function LoginScreen() {
  const tema = useTheme();
  const { entrarComGoogle, entrarModoDemo, erro } = useAuth();

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]}>
      <View style={styles.conteudo}>
        <View style={styles.marca}>
          <View style={[styles.iconeMarca, { backgroundColor: tema.accentSoft }]}>
            <Ionicons name="pulse" size={34} color={tema.accent} />
          </View>
          <ThemedText style={styles.logo}>LifeOs</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centro}>
            Estudos e treinos adaptados ao seu trabalho e à sua energia.
          </ThemedText>
        </View>

        <View style={styles.acoes}>
          <Botao icone="logo-google" rotulo="Entrar com Google" onPress={entrarComGoogle} />
          <Botao
            icone="phone-portrait-outline"
            rotulo="Usar offline no aparelho"
            variante="secundario"
            onPress={entrarModoDemo}
          />
          {erro ? (
            <ThemedText type="small" style={[styles.centro, { color: tema.consistencia }]}>
              {erro}
            </ThemedText>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1, padding: Spacing.four, alignItems: 'center' },
  conteudo: { flex: 1, width: '100%', maxWidth: MaxContentWidth, justifyContent: 'space-between' },
  marca: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.two },
  iconeMarca: {
    width: 68,
    height: 68,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  logo: { fontSize: 40, lineHeight: 48, fontWeight: 800, letterSpacing: -1 },
  centro: { textAlign: 'center' },
  acoes: { gap: Spacing.two },
});
