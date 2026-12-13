import { StyleSheet, View } from 'react-native';

import { Botao, Cartao } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularNivel, calcularSequencia, listarSelos, somarBarras } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

function Barra({ rotulo, cor, pontos }: { rotulo: string; cor: string; pontos: number }) {
  const tema = useTheme();
  const { nivel, progressoPct, paraProximo } = calcularNivel(pontos);

  return (
    <View style={styles.barra}>
      <View style={styles.linhaRotulo}>
        <ThemedText type="smallBold">{rotulo}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Nível {nivel} · faltam {paraProximo} XP
        </ThemedText>
      </View>
      <View style={[styles.trilho, { backgroundColor: tema.backgroundSelected }]}>
        <View
          style={[
            styles.preenchimento,
            { backgroundColor: cor, width: `${Math.max(4, progressoPct)}%` },
          ]}
        />
      </View>
    </View>
  );
}

export default function ProgressoScreen() {
  const tema = useTheme();
  const sair = useAuth((s) => s.sair);
  const modoDemo = useAuth((s) => s.modoDemo);
  const eventosXp = useRotina((s) => s.eventosXp ?? []);

  const barras = somarBarras(eventosXp);
  const sequencia = calcularSequencia(eventosXp, dataLocalISO());
  const selos = listarSelos(eventosXp, sequencia);
  const recentes = [...eventosXp].reverse().slice(0, 5);

  return (
    <Tela titulo="Progresso" subtitulo="Dia cansativo também conta como vitória">
      <Cartao>
        <ThemedText type="smallBold">🔥 Sequência ativa</ThemedText>
        <ThemedText style={styles.numeroSeq}>
          {sequencia} {sequencia === 1 ? 'dia' : 'dias'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Só quebra se o dia passar sem nenhuma ação — micro-passo e descanso planejado mantêm o ritmo.
        </ThemedText>
      </Cartao>

      <Cartao>
        <Barra rotulo="🧠 Foco" cor={tema.foco} pontos={barras.foco} />
        <Barra rotulo="💪 Corpo" cor={tema.corpo} pontos={barras.corpo} />
        <Barra rotulo="🛡️ Consistência" cor={tema.consistencia} pontos={barras.consistencia} />
      </Cartao>

      <Cartao>
        <ThemedText type="smallBold">🏅 Selos</ThemedText>
        <View style={styles.listaSelos}>
          {selos.map((s) => (
            <View
              key={s.id}
              style={[
                styles.seloItem,
                {
                  backgroundColor: s.conquistado ? tema.accentSoft : tema.background,
                  opacity: s.conquistado ? 1 : 0.55,
                },
              ]}>
              <ThemedText style={styles.seloEmoji}>{s.emoji}</ThemedText>
              <View style={styles.flex1}>
                <ThemedText type="smallBold">{s.titulo}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {s.descricao}
                </ThemedText>
              </View>
            </View>
          ))}
        </View>
      </Cartao>

      {recentes.length > 0 ? (
        <Cartao>
          <ThemedText type="smallBold">✨ Últimas conquistas</ThemedText>
          {recentes.map((ev) => (
            <View key={ev.id} style={styles.linhaRotulo}>
              <ThemedText type="small" style={styles.flex1}>
                {ev.motivo}
              </ThemedText>
              <ThemedText type="smallBold" themeColor="textSecondary">
                +{ev.pontos} XP
              </ThemedText>
            </View>
          ))}
        </Cartao>
      ) : null}

      <Botao
        rotulo={modoDemo ? 'Sair do modo demonstração' : 'Sair da conta'}
        variante="secundario"
        onPress={sair}
      />
    </Tela>
  );
}

const styles = StyleSheet.create({
  numeroSeq: { fontSize: 32, lineHeight: 38, fontWeight: 800 },
  barra: { gap: Spacing.one, marginBottom: Spacing.two },
  linhaRotulo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  trilho: { height: 10, borderRadius: 5, overflow: 'hidden' },
  preenchimento: { height: '100%', borderRadius: 5 },
  listaSelos: { gap: Spacing.two },
  seloItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: Spacing.three,
  },
  seloEmoji: { fontSize: 24, lineHeight: 30 },
  flex1: { flex: 1 },
});
