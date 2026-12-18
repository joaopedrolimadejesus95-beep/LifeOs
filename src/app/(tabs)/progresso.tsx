import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Botao, Cartao, EstadoVazio, GrupoLista, type NomeIcone } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularNivel, calcularSequencia, listarSelos, somarBarras } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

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
        <ThemedText type="monoTime" themeColor="textSecondary">
          Nv {nivel} · faltam {paraProximo} XP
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
  const usuarioAtual = useAuth((s) => s.usuarioAtual);
  const eventosXp = useRotina((s) => s.eventosXp ?? []);

  const barras = somarBarras(eventosXp);
  const sequencia = calcularSequencia(eventosXp, dataLocalISO());
  const selos = listarSelos(eventosXp, sequencia);
  const recentes = [...eventosXp].reverse().slice(0, 5);

  return (
    <Tela
      titulo="Progresso"
      subtitulo={
        usuarioAtual
          ? `${usuarioAtual.nome} · ${usuarioAtual.objetivo || 'Constância sem culpa'}`
          : 'Constância sem culpa'
      }
      acaoDireita={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir meu perfil"
          onPress={() => router.push('/perfil')}
          style={styles.btnAvatar}>
          <AvatarPerfil
            nome={usuarioAtual?.nome}
            foto={usuarioAtual?.avatarFoto}
            emoji={usuarioAtual?.avatarEmoji}
            cor={usuarioAtual?.avatarCor}
            tamanho={34}
          />
        </Pressable>
      }>
      {/* Hero de Sequência + Stories */}
      <Cartao>
        <View style={styles.linhaSeq}>
          <View style={[styles.circuloSeq, { backgroundColor: tema.backgroundSelected }]}>
            <Ionicons name="flame-outline" size={24} color={tema.consistencia} />
          </View>
          <View style={styles.flex1}>
            <ThemedText style={styles.numeroSeq}>
              {sequencia} {sequencia === 1 ? 'dia' : 'dias'}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Sequência ativa · micro-passos e descanso mantêm
            </ThemedText>
          </View>
        </View>
        <Botao
          icone="share-social-outline"
          rotulo="Retrospectiva para Stories"
          variante="secundario"
          onPress={() => router.push('/retrospectiva')}
        />
      </Cartao>

      {/* Níveis e Barras */}
      <Cartao>
        <ThemedText type="sectionLabel" themeColor="textSecondary">
          Pilares da rotina
        </ThemedText>
        <Barra icone="book-outline" rotulo="Foco" cor={tema.foco} pontos={barras.foco} />
        <Barra icone="barbell-outline" rotulo="Corpo" cor={tema.corpo} pontos={barras.corpo} />
        <Barra
          icone="shield-checkmark-outline"
          rotulo="Consistência"
          cor={tema.consistencia}
          pontos={barras.consistencia}
        />
      </Cartao>

      {/* Conquistas com ícones vetoriais limpos */}
      <GrupoLista titulo="Conquistas">
        {selos.map((s, idx) => (
          <View
            key={s.id}
            style={[
              styles.seloLinha,
              idx < selos.length - 1 && { borderBottomWidth: 1, borderBottomColor: tema.border },
            ]}>
            <View
              style={[
                styles.seloCirculo,
                {
                  backgroundColor: s.conquistado ? tema.accentSoft : tema.backgroundSelected,
                },
              ]}>
              <Ionicons
                name={s.icone}
                size={18}
                color={s.conquistado ? tema.accentText : tema.textSecondary}
              />
            </View>
            <View style={styles.flex1}>
              <ThemedText
                type="smallBold"
                style={{ color: s.conquistado ? tema.text : tema.textSecondary }}>
                {s.titulo}
              </ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                {s.descricao}
              </ThemedText>
            </View>
            <Ionicons
              name={s.conquistado ? 'checkmark-circle' : 'lock-closed-outline'}
              size={16}
              color={s.conquistado ? tema.corpo : tema.textSecondary}
            />
          </View>
        ))}
      </GrupoLista>

      {/* Atividade recente */}
      {recentes.length === 0 ? (
        <EstadoVazio
          emCartao
          icone="trending-up-outline"
          titulo="Nenhuma atividade registrada"
          texto="Conclua um bloco ou marque um descanso na aba Hoje para acompanhar sua evolução."
        />
      ) : (
        <GrupoLista titulo="Atividade recente">
          {recentes.map((ev, idx) => (
            <View
              key={ev.id}
              style={[
                styles.atividadeLinha,
                idx < recentes.length - 1 && { borderBottomWidth: 1, borderBottomColor: tema.border },
              ]}>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.flex1}>
                {ev.motivo}
              </ThemedText>
              <ThemedText type="monoTime" style={{ color: tema.corpo }}>
                +{ev.pontos} XP
              </ThemedText>
            </View>
          ))}
        </GrupoLista>
      )}
    </Tela>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  btnAvatar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linhaSeq: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  circuloSeq: {
    width: 46,
    height: 46,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numeroSeq: { fontSize: 24, lineHeight: 28, fontWeight: '700', letterSpacing: -0.3 },
  barra: { gap: 6 },
  linhaRotulo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
  linhaIcone: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  trilho: { height: 7, borderRadius: Radius.pill, overflow: 'hidden' },
  preenchimento: { height: '100%', borderRadius: Radius.pill },
  seloLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.md,
  },
  seloCirculo: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  atividadeLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 46,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
