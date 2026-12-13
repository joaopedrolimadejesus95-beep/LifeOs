import { StyleSheet, View } from 'react-native';

import { Botao, Cartao } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/stores/auth';

function Barra({ rotulo, cor, valor }: { rotulo: string; cor: string; valor: number }) {
  const tema = useTheme();
  return (
    <View style={styles.barra}>
      <View style={styles.linhaRotulo}>
        <ThemedText type="small">{rotulo}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Nível 1
        </ThemedText>
      </View>
      <View style={[styles.trilho, { backgroundColor: tema.backgroundSelected }]}>
        <View style={[styles.preenchimento, { backgroundColor: cor, width: `${valor}%` }]} />
      </View>
    </View>
  );
}

export default function ProgressoScreen() {
  const tema = useTheme();
  const sair = useAuth((s) => s.sair);
  const modoDemo = useAuth((s) => s.modoDemo);

  return (
    <Tela titulo="Progresso" subtitulo="Dia cansativo também conta como vitória">
      <Cartao>
        <Barra rotulo="🧠 Foco" cor={tema.foco} valor={4} />
        <Barra rotulo="💪 Corpo" cor={tema.corpo} valor={4} />
        <Barra rotulo="🛡️ Consistência" cor={tema.consistencia} valor={4} />
      </Cartao>

      <Cartao>
        <ThemedText type="smallBold">Sequência</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          0 dias. Ela só quebra se o dia passar sem nenhuma ação, nem micro-passo, nem descanso planejado.
        </ThemedText>
      </Cartao>

      <Botao rotulo={modoDemo ? 'Sair do modo demonstração' : 'Sair da conta'} variante="secundario" onPress={sair} />
    </Tela>
  );
}

const styles = StyleSheet.create({
  barra: { gap: Spacing.one, marginBottom: Spacing.two },
  linhaRotulo: { flexDirection: 'row', justifyContent: 'space-between' },
  trilho: { height: 10, borderRadius: 5, overflow: 'hidden' },
  preenchimento: { height: '100%', borderRadius: 5 },
});
