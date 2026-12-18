import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Botao, Cartao, type NomeIcone } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularNivel, calcularSequencia, listarSelos, somarBarras } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';
import { Pressable } from 'react-native';

function Barra({
  icone,
  rotulo,
  cor,
  pontos,
}: {
  icone: NomeIcone;
  rotulo: string;
  cor: string;
  pontos: number;
}) {
  const tema = useTheme();
  const { nivel, progressoPct, paraProximo } = calcularNivel(pontos);

  return (
    <View style={styles.barra}>
      <View style={styles.linhaRotulo}>
        <View style={styles.linhaIcone}>
          <Ionicons name={icone} size={16} color={cor} />
          <ThemedText type="smallBold">{rotulo}</ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Nv {nivel} · -{paraProximo} XP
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
  const usuarioAtual = useAuth((s) => s.usuarioAtual);
  const eventosXp = useRotina((s) => s.eventosXp ?? []);

  const barras = somarBarras(eventosXp);
  const sequencia = calcularSequencia(eventosXp, dataLocalISO());
  const selos = listarSelos(eventosXp, sequencia);
  const recentes = [...eventosXp].reverse().slice(0, 4);

  return (
    <Tela
      titulo="Progresso"
      subtitulo={
        usuarioAtual
          ? `${usuarioAtual.nome} · ${usuarioAtual.objetivo || usuarioAtual.email}`
          : 'Constância sem culpa'
      }
      acaoDireita={
        <Pressable onPress={() => router.push('/perfil')} hitSlop={6}>
          <AvatarPerfil
            nome={usuarioAtual?.nome}
            emoji={usuarioAtual?.avatarEmoji}
            cor={usuarioAtual?.avatarCor}
            tamanho={36}
          />
        </Pressable>
      }>
      <Cartao corBordaLateral={tema.consistencia}>
        <View style={styles.linhaSeq}>
          <View style={[styles.circuloSeq, { backgroundColor: tema.backgroundSelected }]}>
            <Ionicons name="flame" size={24} color={tema.consistencia} />
          </View>
          <View style={styles.flex1}>
            <ThemedText style={styles.numeroSeq}>
              {sequencia} {sequencia === 1 ? 'dia' : 'dias'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Sequência ativa · micro-passos e descanso mantêm
            </ThemedText>
          </View>
        </View>
      </Cartao>

      <Cartao>
        <Barra icone="book-outline" rotulo="Foco" cor={tema.foco} pontos={barras.foco} />
        <Barra icone="barbell-outline" rotulo="Corpo" cor={tema.corpo} pontos={barras.corpo} />
        <Barra
          icone="shield-checkmark-outline"
          rotulo="Consistência"
          cor={tema.consistencia}
          pontos={barras.consistencia}
        />
      </Cartao>

      <Cartao corBordaLateral={tema.accent}>
        <ThemedText type="smallBold">Retrospectiva para Stories</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Gere seu card 9:16 da semana ou do mês para postar no Instagram.
        </ThemedText>
        <Botao
          icone="share-social-outline"
          rotulo="Gerar card para Stories"
          onPress={() => router.push('/retrospectiva')}
        />
      </Cartao>

      <Cartao>
        <ThemedText type="smallBold">Conquistas</ThemedText>
        <View style={styles.gridSelos}>
          {selos.map((s) => (
            <View
              key={s.id}
              style={[
                styles.seloItem,
                {
                  backgroundColor: s.conquistado ? tema.accentSoft : tema.background,
                  borderColor: s.conquistado ? tema.accent : tema.border,
                  opacity: s.conquistado ? 1 : 0.45,
                },
              ]}>
              <ThemedText style={styles.seloEmoji}>{s.emoji}</ThemedText>
              <ThemedText type="smallBold" numberOfLines={1}>
                {s.titulo}
              </ThemedText>
            </View>
          ))}
        </View>
      </Cartao>

      {recentes.length > 0 ? (
        <Cartao>
          <ThemedText type="smallBold">Atividade recente</ThemedText>
          {recentes.map((ev) => (
            <View key={ev.id} style={styles.linhaRotulo}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.flex1}>
                {ev.motivo}
              </ThemedText>
              <ThemedText type="smallBold" style={{ color: tema.corpo }}>
                +{ev.pontos} XP
              </ThemedText>
            </View>
          ))}
        </Cartao>
      ) : null}

      <Botao
        icone="log-out-outline"
        rotulo={usuarioAtual?.provedor === 'demo' ? 'Sair do modo visitante' : 'Sair da conta'}
        variante="ghost"
        onPress={sair}
      />
    </Tela>
  );
}

const styles = StyleSheet.create({
  linhaSeq: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  circuloSeq: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numeroSeq: { fontSize: 26, lineHeight: 30, fontWeight: 800 },
  barra: { gap: 6, marginBottom: Spacing.one },
  linhaRotulo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  linhaIcone: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trilho: { height: 8, borderRadius: 4, overflow: 'hidden' },
  preenchimento: { height: '100%', borderRadius: 4 },
  gridSelos: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  seloItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  seloEmoji: { fontSize: 16, lineHeight: 20 },
  flex1: { flex: 1 },
});
