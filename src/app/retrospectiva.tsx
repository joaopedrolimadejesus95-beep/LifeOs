import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { type ComponentRef, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  gerarDadosRetrospectiva,
  type DadosRetrospectiva,
  type PeriodoRetrospectiva,
} from '@/lib/retrospectiva';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

type EstiloStory = {
  id: 'midnight' | 'aurora' | 'solar';
  rotulo: string;
  fundo: string;
  cartao: string;
  borda: string;
  destaque: string;
  secundaria: string;
};

const ESTILOS: EstiloStory[] = [
  {
    id: 'midnight',
    rotulo: 'Midnight',
    fundo: '#090D1A',
    cartao: '#131A30',
    borda: '#29355C',
    destaque: '#637BFF',
    secundaria: '#2DD4BF',
  },
  {
    id: 'aurora',
    rotulo: 'Aurora',
    fundo: '#061517',
    cartao: '#0E2429',
    borda: '#1F4B53',
    destaque: '#2DD4BF',
    secundaria: '#A7F3D0',
  },
  {
    id: 'solar',
    rotulo: 'Solar',
    fundo: '#151008',
    cartao: '#241B0D',
    borda: '#45341A',
    destaque: '#FBBF24',
    secundaria: '#FB923C',
  },
];

const EXEMPLO_CHEIO: DadosRetrospectiva = {
  periodo: 'semana',
  rotuloPeriodo: 'ÚLTIMOS 7 DIAS',
  tituloArquetipo: 'INABALÁVEL',
  sequenciaDias: 6,
  diasAtivos: 6,
  acoesConcluidas: 11,
  diasModoAdaptado: 2,
  entregasConcluidas: 2,
  xpTotal: 145,
  focoXp: 60,
  corpoXp: 48,
  consistenciaXp: 37,
  nivelGeral: 3,
  fraseDestaque: 'Mesmo nos dias mais cansativos, você adaptou e não desistiu.',
};

function desenharCanvasWeb(
  dados: DadosRetrospectiva,
  estilo: EstiloStory,
  nomeUsuario: string
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = estilo.fundo;
  ctx.fillRect(0, 0, 1080, 1920);

  const grad1 = ctx.createRadialGradient(880, 260, 20, 880, 260, 560);
  grad1.addColorStop(0, `${estilo.destaque}44`);
  grad1.addColorStop(1, 'transparent');
  ctx.fillStyle = grad1;
  ctx.fillRect(0, 0, 1080, 1000);

  const grad2 = ctx.createRadialGradient(180, 1520, 20, 180, 1520, 520);
  grad2.addColorStop(0, `${estilo.secundaria}2E`);
  grad2.addColorStop(1, 'transparent');
  ctx.fillStyle = grad2;
  ctx.fillRect(0, 900, 1080, 1020);

  // Cabeçalho
  ctx.fillStyle = '#F4F6FA';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('LifeOs', 96, 160);

  ctx.fillStyle = estilo.destaque;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${dados.rotuloPeriodo} · NÍVEL ${dados.nivelGeral}`, 96, 212);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '32px sans-serif';
  ctx.fillText(`@${nomeUsuario.toLowerCase()}`, 96, 264);

  // Arquétipo + Hero
  ctx.fillStyle = estilo.secundaria;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(dados.tituloArquetipo, 96, 385);

  ctx.fillStyle = estilo.destaque;
  ctx.font = 'bold 210px sans-serif';
  ctx.fillText(String(dados.sequenciaDias), 96, 585);

  ctx.fillStyle = '#F4F6FA';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(dados.sequenciaDias === 1 ? 'dia seguido' : 'dias seguidos', 96, 658);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '36px sans-serif';
  ctx.fillText(dados.fraseDestaque.slice(0, 48), 96, 738);
  if (dados.fraseDestaque.length > 48) {
    ctx.fillText(dados.fraseDestaque.slice(48).trim(), 96, 788);
  }

  // Pilares com barra proporcional
  const maxPilar = Math.max(10, dados.focoXp, dados.corpoXp, dados.consistenciaXp);
  const pilares = [
    { titulo: 'FOCO', valor: dados.focoXp, cor: '#818CF8' },
    { titulo: 'CORPO', valor: dados.corpoXp, cor: '#2DD4BF' },
    { titulo: 'CONSISTÊNCIA', valor: dados.consistenciaXp, cor: '#FBBF24' },
  ];

  pilares.forEach((p, idx) => {
    const y = 860 + idx * 195;
    ctx.fillStyle = estilo.cartao;
    ctx.strokeStyle = estilo.borda;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(96, y, 888, 165, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.cor;
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(p.titulo, 144, y + 60);

    ctx.fillStyle = '#F4F6FA';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(`${p.valor} XP`, 760, y + 64);

    // Trilho da barra
    ctx.fillStyle = '#0B0D11';
    ctx.beginPath();
    ctx.roundRect(144, y + 102, 792, 20, 10);
    ctx.fill();

    const largura = Math.max(36, Math.round((p.valor / maxPilar) * 792));
    ctx.fillStyle = p.cor;
    ctx.beginPath();
    ctx.roundRect(144, y + 102, largura, 20, 10);
    ctx.fill();
  });

  // Resumo inferior
  ctx.fillStyle = estilo.cartao;
  ctx.beginPath();
  ctx.roundRect(96, 1480, 888, 190, 28);
  ctx.fill();

  const stats = [
    { label: 'BLOCOS', val: String(dados.acoesConcluidas) },
    { label: 'DIAS ATIVOS', val: String(dados.diasAtivos) },
    { label: 'SEM DESISTIR', val: String(dados.diasModoAdaptado) },
  ];
  stats.forEach((st, i) => {
    const x = 156 + i * 285;
    ctx.fillStyle = '#8B93A7';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(st.label, x, 1548);
    ctx.fillStyle = estilo.secundaria;
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(st.val, x, 1622);
  });

  ctx.fillStyle = '#8B93A7';
  ctx.font = '28px sans-serif';
  ctx.fillText('Dia bom ou cansado, sigo no ritmo · lifeos.app', 96, 1800);

  return canvas;
}

async function compartilharOuBaixarWeb(
  dados: DadosRetrospectiva,
  estilo: EstiloStory,
  nomeUsuario: string
): Promise<'shared' | 'downloaded'> {
  const canvas = desenharCanvasWeb(dados, estilo, nomeUsuario);
  if (!canvas) throw new Error('Canvas indisponível');

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );

  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], `lifeos-retrospectiva-${dados.periodo}.png`, {
      type: 'image/png',
    });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: `LifeOs · ${dados.tituloArquetipo}`,
        text: `${dados.sequenciaDias} dia(s) seguidos no LifeOs!`,
      });
      return 'shared';
    }
  }

  const link = document.createElement('a');
  link.download = `lifeos-retrospectiva-${dados.periodo}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return 'downloaded';
}

export default function RetrospectivaScreen() {
  const tema = useTheme();
  const eventosXp = useRotina((s) => s.eventosXp ?? []);
  const entregas = useRotina((s) => s.entregas);
  const usuarioAtual = useAuth((s) => s.usuarioAtual);

  const [periodo, setPeriodo] = useState<PeriodoRetrospectiva>('semana');
  const [estiloId, setEstiloId] = useState<EstiloStory['id']>('midnight');
  const [telaCheia, setTelaCheia] = useState(false);
  const [simularCheio, setSimularCheio] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);

  const cardRef = useRef<ComponentRef<typeof View>>(null);

  const estilo = ESTILOS.find((e) => e.id === estiloId) ?? ESTILOS[0];
  const dadosReais = gerarDadosRetrospectiva({ eventosXp, entregas, periodo });
  const dados = simularCheio ? { ...EXEMPLO_CHEIO, periodo, rotuloPeriodo: dadosReais.rotuloPeriodo } : dadosReais;
  const maxPilar = Math.max(10, dados.focoXp, dados.corpoXp, dados.consistenciaXp);
  const nomeUsuario = usuarioAtual?.nome ? usuarioAtual.nome.split(' ')[0] : 'meu.ritmo';

  const compartilharStories = async () => {
    setStatus(null);
    setExportando(true);
    try {
      if (Platform.OS === 'web') {
        const modoWeb = await compartilharOuBaixarWeb(dados, estilo, nomeUsuario);
        setStatus(
          modoWeb === 'shared'
            ? '✓ Imagem compartilhada!'
            : '✓ Imagem 1080×1920 baixada! É só postar no Status do WhatsApp ou Instagram Stories.'
        );
        return;
      }

      const uri = await captureRef(cardRef, { format: 'png', quality: 1 });
      const podeCompartilhar = await Sharing.isAvailableAsync();
      if (!podeCompartilhar) {
        setStatus('Compartilhamento indisponível neste aparelho. Use o modo tela cheia para print.');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Compartilhar no WhatsApp, Instagram Stories...',
      });
    } catch {
      setStatus('Não foi possível gerar a imagem. Toque em "Tela cheia" para tirar print.');
    } finally {
      setExportando(false);
    }
  };

  const compartilharWhatsAppTexto = async () => {
    const mensagem = [
      `🔥 *${dados.tituloArquetipo} · LifeOs (${dados.rotuloPeriodo})*`,
      `${dados.sequenciaDias} ${dados.sequenciaDias === 1 ? 'dia seguido' : 'dias seguidos'} no ritmo!`,
      `🧠 Foco: ${dados.focoXp} XP · 💪 Corpo: ${dados.corpoXp} XP · 🛡️ Consistência: ${dados.consistenciaXp} XP`,
      `_${dados.fraseDestaque}_`,
    ].join('\n');
    await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(mensagem)}`);
  };

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]}>
      {!telaCheia ? (
        <View style={styles.topoControles}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Ionicons name="close" size={24} color={tema.textSecondary} />
          </Pressable>
          <ThemedText type="smallBold">Retrospectiva Stories</ThemedText>
          <Pressable onPress={() => setTelaCheia(true)} hitSlop={8}>
            <Ionicons name="expand-outline" size={22} color={tema.text} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[styles.scroll, telaCheia && styles.scrollCheio]}
        showsVerticalScrollIndicator={false}>
        {!telaCheia ? (
          <View style={styles.filtros}>
            <View
              style={[
                styles.segmentos,
                { backgroundColor: tema.backgroundElement, borderColor: tema.border },
              ]}>
              {(
                [
                  { id: 'semana', rotulo: '7 dias' },
                  { id: 'mes', rotulo: '30 dias' },
                  { id: 'tudo', rotulo: 'Tudo' },
                ] as const
              ).map((op) => {
                const ativo = periodo === op.id;
                return (
                  <Pressable
                    key={op.id}
                    onPress={() => setPeriodo(op.id)}
                    style={[styles.segItem, ativo && { backgroundColor: tema.accentSoft }]}>
                    <ThemedText
                      style={{
                        fontSize: 13,
                        color: ativo ? tema.text : tema.textSecondary,
                        fontWeight: ativo ? '600' : '500',
                      }}>
                      {op.rotulo}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.linhaTemas}>
              {ESTILOS.map((est) => {
                const ativo = est.id === estiloId;
                return (
                  <Pressable
                    key={est.id}
                    onPress={() => setEstiloId(est.id)}
                    style={[
                      styles.pillTema,
                      {
                        backgroundColor: est.cartao,
                        borderColor: ativo ? est.destaque : est.borda,
                      },
                    ]}>
                    <View style={[styles.pontoCor, { backgroundColor: est.destaque }]} />
                    <ThemedText style={{ fontSize: 12, color: '#F4F6FA' }}>{est.rotulo}</ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* CARD 9:16 PARA STORIES */}
        <Pressable
          onPress={telaCheia ? () => setTelaCheia(false) : undefined}
          style={styles.storyWrap}>
          <View
            ref={cardRef}
            collapsable={false}
            style={[
              styles.storyCard,
              { backgroundColor: estilo.fundo, borderColor: estilo.borda },
            ]}>
            {/* Orbes decorativas para profundidade */}
            <View style={[styles.orbeTopo, { backgroundColor: `${estilo.destaque}22` }]} />
            <View style={[styles.orbeBase, { backgroundColor: `${estilo.secundaria}18` }]} />

            {/* Topo do Story */}
            <View style={styles.storyTopo}>
              <View style={styles.storyMarca}>
                <View style={[styles.storyIcone, { backgroundColor: `${estilo.destaque}2A` }]}>
                  <Ionicons name="pulse" size={18} color={estilo.destaque} />
                </View>
                <View>
                  <ThemedText style={styles.storyLogo}>LifeOs</ThemedText>
                  <ThemedText style={[styles.storyPeriodo, { color: estilo.destaque }]}>
                    {dados.rotuloPeriodo} · NV {dados.nivelGeral}
                  </ThemedText>
                </View>
              </View>
              <ThemedText style={styles.storyUser}>@{nomeUsuario.toLowerCase()}</ThemedText>
            </View>

            {/* Destaque Motivador */}
            <View style={styles.storyHero}>
              <View style={[styles.seloArquetipo, { backgroundColor: `${estilo.secundaria}20` }]}>
                <Ionicons name="flame" size={13} color={estilo.secundaria} />
                <ThemedText style={[styles.arquetipoTexto, { color: estilo.secundaria }]}>
                  {dados.tituloArquetipo}
                </ThemedText>
              </View>

              <View style={styles.linhaHero}>
                <ThemedText style={[styles.storyNumero, { color: estilo.destaque }]}>
                  {dados.sequenciaDias}
                </ThemedText>
                <ThemedText style={styles.storyRotuloHero}>
                  {dados.sequenciaDias === 1 ? 'dia\nseguido' : 'dias\nseguidos'}
                </ThemedText>
              </View>

              <ThemedText style={styles.storyFrase}>{dados.fraseDestaque}</ThemedText>
            </View>

            {/* 3 Pilares com barra proporcional */}
            <View style={styles.storyPilares}>
              <PilarStory
                titulo="FOCO"
                xp={dados.focoXp}
                max={maxPilar}
                cor="#818CF8"
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
              <PilarStory
                titulo="CORPO"
                xp={dados.corpoXp}
                max={maxPilar}
                cor="#2DD4BF"
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
              <PilarStory
                titulo="CONSISTÊNCIA"
                xp={dados.consistenciaXp}
                max={maxPilar}
                cor="#FBBF24"
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
            </View>

            {/* Rodapé de métricas */}
            <View
              style={[
                styles.storyResumo,
                { backgroundColor: estilo.cartao, borderColor: estilo.borda },
              ]}>
              <View style={styles.statBox}>
                <ThemedText style={styles.statLabel}>BLOCOS</ThemedText>
                <ThemedText style={[styles.statVal, { color: estilo.secundaria }]}>
                  {dados.acoesConcluidas}
                </ThemedText>
              </View>
              <View style={styles.statBox}>
                <ThemedText style={styles.statLabel}>DIAS ATIVOS</ThemedText>
                <ThemedText style={[styles.statVal, { color: estilo.secundaria }]}>
                  {dados.diasAtivos}
                </ThemedText>
              </View>
              <View style={styles.statBox}>
                <ThemedText style={styles.statLabel}>SEM DESISTIR</ThemedText>
                <ThemedText style={[styles.statVal, { color: estilo.secundaria }]}>
                  {dados.diasModoAdaptado}
                </ThemedText>
              </View>
            </View>

            <ThemedText style={styles.storyRodape}>
              Dia bom ou cansado, sigo no ritmo · lifeos.app
            </ThemedText>
          </View>
        </Pressable>

        {!telaCheia ? (
          <View style={styles.acoes}>
            {dadosReais.xpTotal === 0 ? (
              <Botao
                icone={simularCheio ? 'refresh-outline' : 'sparkles-outline'}
                rotulo={simularCheio ? 'Voltar para meus dados reais' : 'Pré-visualizar semana cheia'}
                variante="ghost"
                onPress={() => setSimularCheio((v) => !v)}
              />
            ) : null}
            {status ? (
              <ThemedText type="small" style={[styles.centro, { color: tema.corpo }]}>
                {status}
              </ThemedText>
            ) : null}
            <Botao
              icone="share-social-outline"
              rotulo={
                exportando
                  ? 'Gerando imagem...'
                  : 'Compartilhar imagem (Stories / WhatsApp)'
              }
              desabilitado={exportando}
              onPress={() => void compartilharStories()}
            />
            <Botao
              icone="logo-whatsapp"
              rotulo="Enviar resumo no WhatsApp"
              variante="secundario"
              onPress={() => void compartilharWhatsAppTexto()}
            />
            <Botao
              icone="expand-outline"
              rotulo="Modo tela cheia (para print)"
              variante="ghost"
              onPress={() => setTelaCheia(true)}
            />
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centro}>
            Toque no card para sair da tela cheia
          </ThemedText>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function PilarStory({
  titulo,
  xp,
  max,
  cor,
  fundo,
  borda,
}: {
  titulo: string;
  xp: number;
  max: number;
  cor: string;
  fundo: string;
  borda: string;
}) {
  const pct = xp > 0 ? Math.max(10, Math.round((xp / max) * 100)) : 4;
  return (
    <View style={[styles.pilarBox, { backgroundColor: fundo, borderColor: borda }]}>
      <View style={styles.pilarTopo}>
        <ThemedText style={[styles.pilarTitulo, { color: cor }]}>{titulo}</ThemedText>
        <ThemedText style={styles.pilarXp}>{xp} XP</ThemedText>
      </View>
      <View style={styles.pilarTrilho}>
        <View style={[styles.pilarFill, { backgroundColor: cor, width: `${pct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  topoControles: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  scroll: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  scrollCheio: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingTop: Spacing.two,
  },
  filtros: { gap: Spacing.two },
  segmentos: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segItem: { flex: 1, paddingVertical: 7, borderRadius: 9, alignItems: 'center' },
  linhaTemas: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.two },
  pillTema: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  pontoCor: { width: 10, height: 10, borderRadius: 5 },
  storyWrap: { alignItems: 'center' },
  storyCard: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 9 / 16,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  orbeTopo: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    top: -70,
    right: -60,
  },
  orbeBase: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    bottom: -60,
    left: -70,
  },
  storyTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  storyMarca: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  storyIcone: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyLogo: { fontSize: 16, fontWeight: '800', color: '#F4F6FA' },
  storyPeriodo: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  storyUser: { fontSize: 12, color: '#94A3B8', fontWeight: '600' },
  storyHero: { gap: 6 },
  seloArquetipo: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  arquetipoTexto: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  linhaHero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  storyNumero: { fontSize: 64, lineHeight: 68, fontWeight: '800', letterSpacing: -2 },
  storyRotuloHero: { fontSize: 18, lineHeight: 22, fontWeight: '700', color: '#F4F6FA' },
  storyFrase: { fontSize: 13, lineHeight: 18, color: '#CBD5E1' },
  storyPilares: { gap: 8 },
  pilarBox: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    gap: 6,
  },
  pilarTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pilarTitulo: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  pilarXp: { fontSize: 14, fontWeight: '800', color: '#F4F6FA' },
  pilarTrilho: { height: 5, borderRadius: 3, backgroundColor: '#0B0D11', overflow: 'hidden' },
  pilarFill: { height: '100%', borderRadius: 3 },
  storyResumo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  statBox: { gap: 2 },
  statLabel: { fontSize: 9, fontWeight: '700', color: '#8B93A7', letterSpacing: 0.6 },
  statVal: { fontSize: 19, fontWeight: '800' },
  storyRodape: { fontSize: 10, color: '#8B93A7', textAlign: 'center' },
  acoes: { gap: Spacing.two },
  centro: { textAlign: 'center' },
});
