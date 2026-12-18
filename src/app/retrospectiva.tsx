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
    fundo: '#0B0F1C',
    cartao: '#141B30',
    borda: '#273256',
    destaque: '#637BFF',
    secundaria: '#2DD4BF',
  },
  {
    id: 'aurora',
    rotulo: 'Aurora',
    fundo: '#081618',
    cartao: '#0F2529',
    borda: '#1E464D',
    destaque: '#2DD4BF',
    secundaria: '#A7F3D0',
  },
  {
    id: 'solar',
    rotulo: 'Solar',
    fundo: '#141009',
    cartao: '#211A0E',
    borda: '#3E3019',
    destaque: '#FBBF24',
    secundaria: '#FB923C',
  },
];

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

  // Fundo 9:16
  ctx.fillStyle = estilo.fundo;
  ctx.fillRect(0, 0, 1080, 1920);

  // Brilho sutil no topo
  const grad = ctx.createRadialGradient(540, 320, 40, 540, 320, 620);
  grad.addColorStop(0, `${estilo.destaque}33`);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1100);

  // Cabeçalho
  ctx.fillStyle = '#F4F6FA';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('LifeOs', 96, 160);

  ctx.fillStyle = estilo.destaque;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(dados.rotuloPeriodo, 96, 214);

  ctx.fillStyle = '#8B93A7';
  ctx.font = '32px sans-serif';
  ctx.fillText(nomeUsuario, 96, 268);

  // Número herói
  ctx.fillStyle = estilo.destaque;
  ctx.font = 'bold 210px sans-serif';
  ctx.fillText(String(dados.sequenciaDias), 96, 560);

  ctx.fillStyle = '#F4F6FA';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(dados.sequenciaDias === 1 ? 'dia seguido' : 'dias seguidos', 96, 635);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '38px sans-serif';
  ctx.fillText(dados.fraseDestaque, 96, 725);

  // 3 pilares
  const pilares = [
    { titulo: 'FOCO', valor: `${dados.focoXp} XP`, cor: '#818CF8' },
    { titulo: 'CORPO', valor: `${dados.corpoXp} XP`, cor: '#2DD4BF' },
    { titulo: 'CONSISTÊNCIA', valor: `${dados.consistenciaXp} XP`, cor: '#FBBF24' },
  ];

  pilares.forEach((p, idx) => {
    const y = 840 + idx * 210;
    ctx.fillStyle = estilo.cartao;
    ctx.strokeStyle = estilo.borda;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(96, y, 888, 170, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.cor;
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(p.titulo, 144, y + 66);

    ctx.fillStyle = '#F4F6FA';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(p.valor, 144, y + 132);
  });

  // Resumo inferior
  ctx.fillStyle = estilo.cartao;
  ctx.beginPath();
  ctx.roundRect(96, 1500, 888, 190, 28);
  ctx.fill();

  const stats = [
    { label: 'BLOCOS', val: String(dados.acoesConcluidas) },
    { label: 'DIAS ATIVOS', val: String(dados.diasAtivos) },
    { label: 'ADAPTADOS', val: String(dados.diasModoAdaptado) },
  ];
  stats.forEach((st, i) => {
    const x = 156 + i * 290;
    ctx.fillStyle = '#8B93A7';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(st.label, x, 1568);
    ctx.fillStyle = estilo.secundaria;
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(st.val, x, 1642);
  });

  // Rodapé
  ctx.fillStyle = '#8B93A7';
  ctx.font = '28px sans-serif';
  ctx.fillText(`Nível ${dados.nivelGeral} · lifeos.app`, 96, 1810);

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
        title: 'Minha retrospectiva no LifeOs',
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
  const [status, setStatus] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);

  const cardRef = useRef<ComponentRef<typeof View>>(null);

  const estilo = ESTILOS.find((e) => e.id === estiloId) ?? ESTILOS[0];
  const dados = gerarDadosRetrospectiva({ eventosXp, entregas, periodo });
  const nomeUsuario = usuarioAtual?.nome ? usuarioAtual.nome.split(' ')[0] : 'Meu ritmo';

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

      const uri = await captureRef(cardRef, {
        format: 'png',
        quality: 1,
      });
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
      `📊 *LifeOs · ${dados.rotuloPeriodo}*`,
      `🔥 ${dados.sequenciaDias} ${dados.sequenciaDias === 1 ? 'dia seguido' : 'dias seguidos'}`,
      `🧠 Foco: ${dados.focoXp} XP · 💪 Corpo: ${dados.corpoXp} XP · 🛡️ Consistência: ${dados.consistenciaXp} XP`,
      `_${dados.fraseDestaque}_`,
    ].join('\n');
    const url = `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
    await Linking.openURL(url);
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
            {/* Topo do Story */}
            <View style={styles.storyTopo}>
              <View style={styles.storyMarca}>
                <View style={[styles.storyIcone, { backgroundColor: `${estilo.destaque}26` }]}>
                  <Ionicons name="pulse" size={18} color={estilo.destaque} />
                </View>
                <View>
                  <ThemedText style={styles.storyLogo}>LifeOs</ThemedText>
                  <ThemedText style={[styles.storyPeriodo, { color: estilo.destaque }]}>
                    {dados.rotuloPeriodo}
                  </ThemedText>
                </View>
              </View>
              <ThemedText style={styles.storyUser}>{nomeUsuario}</ThemedText>
            </View>

            {/* Destaque Principal */}
            <View style={styles.storyHero}>
              <ThemedText style={[styles.storyNumero, { color: estilo.destaque }]}>
                {dados.sequenciaDias}
              </ThemedText>
              <ThemedText style={styles.storyRotuloHero}>
                {dados.sequenciaDias === 1 ? 'dia seguido' : 'dias seguidos'}
              </ThemedText>
              <ThemedText style={styles.storyFrase}>{dados.fraseDestaque}</ThemedText>
            </View>

            {/* 3 Pilares */}
            <View style={styles.storyPilares}>
              <PilarStory
                titulo="FOCO"
                xp={dados.focoXp}
                cor="#818CF8"
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
              <PilarStory
                titulo="CORPO"
                xp={dados.corpoXp}
                cor="#2DD4BF"
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
              <PilarStory
                titulo="CONSISTÊNCIA"
                xp={dados.consistenciaXp}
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
                <ThemedText style={styles.statLabel}>ADAPTADOS</ThemedText>
                <ThemedText style={[styles.statVal, { color: estilo.secundaria }]}>
                  {dados.diasModoAdaptado}
                </ThemedText>
              </View>
            </View>

            <ThemedText style={styles.storyRodape}>
              Nível {dados.nivelGeral} · constância sem culpa
            </ThemedText>
          </View>
        </Pressable>

        {!telaCheia ? (
          <View style={styles.acoes}>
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
  cor,
  fundo,
  borda,
}: {
  titulo: string;
  xp: number;
  cor: string;
  fundo: string;
  borda: string;
}) {
  return (
    <View style={[styles.pilarBox, { backgroundColor: fundo, borderColor: borda }]}>
      <ThemedText style={[styles.pilarTitulo, { color: cor }]}>{titulo}</ThemedText>
      <ThemedText style={styles.pilarXp}>{xp} XP</ThemedText>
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
    padding: 22,
    justifyContent: 'space-between',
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
  storyUser: { fontSize: 13, color: '#8B93A7', fontWeight: '600' },
  storyHero: { gap: 2 },
  storyNumero: { fontSize: 64, lineHeight: 70, fontWeight: '800', letterSpacing: -2 },
  storyRotuloHero: { fontSize: 20, fontWeight: '700', color: '#F4F6FA' },
  storyFrase: { fontSize: 13, lineHeight: 18, color: '#CBD5E1', marginTop: 4 },
  storyPilares: { gap: 8 },
  pilarBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  pilarTitulo: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  pilarXp: { fontSize: 16, fontWeight: '800', color: '#F4F6FA' },
  storyResumo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  statBox: { gap: 2 },
  statLabel: { fontSize: 9, fontWeight: '700', color: '#8B93A7', letterSpacing: 0.6 },
  statVal: { fontSize: 20, fontWeight: '800' },
  storyRodape: { fontSize: 11, color: '#8B93A7', textAlign: 'center' },
  acoes: { gap: Spacing.two },
  centro: { textAlign: 'center' },
});
