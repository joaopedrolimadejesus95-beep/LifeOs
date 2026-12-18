import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { type ComponentRef, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { Botao, SegmentedControl, StatusBanner } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  gerarDadosRetrospectiva,
  type DadosRetrospectiva,
  type PeriodoRetrospectiva,
} from '@/lib/retrospectiva';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

type EstiloWrapped = {
  id: 'wrapped' | 'electric' | 'sunset';
  rotulo: string;
  fundo: string;
  cartao: string;
  borda: string;
  principal: string;
  secundaria: string;
  terciaria: string;
};

const ESTILOS: EstiloWrapped[] = [
  {
    id: 'wrapped',
    rotulo: 'Wrapped',
    fundo: '#101014',
    cartao: '#1A1A22',
    borda: '#2C2C38',
    principal: '#1ED760',
    secundaria: '#C084FC',
    terciaria: '#F472B6',
  },
  {
    id: 'electric',
    rotulo: 'Electric',
    fundo: '#090F24',
    cartao: '#121B3A',
    borda: '#24346B',
    principal: '#38BDF8',
    secundaria: '#34D399',
    terciaria: '#818CF8',
  },
  {
    id: 'sunset',
    rotulo: 'Sunset',
    fundo: '#180D14',
    cartao: '#26141F',
    borda: '#4A243B',
    principal: '#FB7185',
    secundaria: '#FBBF24',
    terciaria: '#FB923C',
  },
];

const EXEMPLO_WRAPPED: DadosRetrospectiva = {
  periodo: 'semana',
  rotuloPeriodo: 'RESUMO DA SEMANA',
  vibeTitulo: 'Sem Quebrar a Corrente',
  fraseDestaque: 'Você adaptou nos dias cansados em vez de desistir.',
  tempoFormatado: '5h 20m',
  totalMinutos: 320,
  sequenciaDias: 6,
  diasAtivos: 6,
  treinosFeitos: 4,
  estudosFeitos: 5,
  diasModoAdaptado: 2,
  entregasConcluidas: 2,
  destaquePrincipal: 'Cálculo II',
};

function desenharCanvasWrapped(
  dados: DadosRetrospectiva,
  estilo: EstiloWrapped,
  nomeUsuario: string
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = estilo.fundo;
  ctx.fillRect(0, 0, 1080, 1920);

  // Formas orgânicas estilo Wrapped
  const grad1 = ctx.createRadialGradient(900, 260, 20, 900, 260, 600);
  grad1.addColorStop(0, `${estilo.principal}44`);
  grad1.addColorStop(1, 'transparent');
  ctx.fillStyle = grad1;
  ctx.fillRect(0, 0, 1080, 1050);

  const grad2 = ctx.createRadialGradient(160, 1500, 20, 160, 1500, 560);
  grad2.addColorStop(0, `${estilo.secundaria}36`);
  grad2.addColorStop(1, 'transparent');
  ctx.fillStyle = grad2;
  ctx.fillRect(0, 850, 1080, 1070);

  // Topo
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('LifeOs', 96, 156);

  ctx.fillStyle = estilo.principal;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(dados.rotuloPeriodo, 96, 208);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '32px sans-serif';
  ctx.fillText(`@${nomeUsuario.toLowerCase()}`, 96, 260);

  // Hero: Tempo dedicado em você
  ctx.fillStyle = estilo.secundaria;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('TEMPO DEDICADO EM VOCÊ', 96, 390);

  ctx.fillStyle = estilo.principal;
  ctx.font = 'bold 165px sans-serif';
  ctx.fillText(dados.tempoFormatado, 96, 555);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(`em ${dados.diasAtivos} ${dados.diasAtivos === 1 ? 'dia ativo' : 'dias ativos'}`, 96, 630);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '34px sans-serif';
  ctx.fillText(dados.fraseDestaque.slice(0, 48), 96, 704);
  if (dados.fraseDestaque.length > 48) {
    ctx.fillText(dados.fraseDestaque.slice(48).trim(), 96, 752);
  }

  // Top 3 editorial estilo Spotify Wrapped
  const topLinhas = [
    { num: '01', label: 'SEU DESTAQUE', valor: dados.destaquePrincipal, cor: estilo.principal },
    {
      num: '02',
      label: 'ESTUDOS & TREINOS',
      valor: `${dados.estudosFeitos} estudos · ${dados.treinosFeitos} treinos`,
      cor: estilo.secundaria,
    },
    { num: '03', label: 'SUA VIBE', valor: dados.vibeTitulo, cor: estilo.terciaria },
  ];

  topLinhas.forEach((item, idx) => {
    const y = 850 + idx * 195;
    ctx.fillStyle = estilo.cartao;
    ctx.strokeStyle = estilo.borda;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(96, y, 888, 165, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = item.cor;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(item.num, 138, y + 102);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(item.label, 245, y + 60);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(item.valor.slice(0, 28), 245, y + 118);
  });

  // Bloco inferior de contraste
  ctx.fillStyle = estilo.cartao;
  ctx.beginPath();
  ctx.roundRect(96, 1480, 888, 185, 28);
  ctx.fill();

  const resumo = [
    { label: 'SEQUÊNCIA', val: `${dados.sequenciaDias}d` },
    { label: 'DIAS LEVES', val: `${dados.diasModoAdaptado}d` },
    { label: 'ENTREGAS', val: String(dados.entregasConcluidas) },
  ];
  resumo.forEach((st, i) => {
    const x = 156 + i * 285;
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(st.label, x, 1546);
    ctx.fillStyle = estilo.principal;
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(st.val, x, 1618);
  });

  ctx.fillStyle = '#94A3B8';
  ctx.font = '28px sans-serif';
  ctx.fillText('Seu ritmo, do seu jeito · lifeos.app', 96, 1796);

  return canvas;
}

async function compartilharOuBaixarWeb(
  dados: DadosRetrospectiva,
  estilo: EstiloWrapped,
  nomeUsuario: string
): Promise<'shared' | 'downloaded'> {
  const canvas = desenharCanvasWrapped(dados, estilo, nomeUsuario);
  if (!canvas) throw new Error('Canvas indisponível');

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );

  if (blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = new File([blob], `lifeos-wrapped-${dados.periodo}.png`, {
      type: 'image/png',
    });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: `LifeOs · ${dados.vibeTitulo}`,
        text: `${dados.tempoFormatado} dedicados em mim no LifeOs!`,
      });
      return 'shared';
    }
  }

  const link = document.createElement('a');
  link.download = `lifeos-wrapped-${dados.periodo}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return 'downloaded';
}

const PERIODOS: readonly { id: PeriodoRetrospectiva; rotulo: string }[] = [
  { id: 'semana', rotulo: '7 dias' },
  { id: 'mes', rotulo: '30 dias' },
  { id: 'tudo', rotulo: 'Tudo' },
];

export default function RetrospectivaScreen() {
  const tema = useTheme();
  const eventosXp = useRotina((s) => s.eventosXp ?? []);
  const entregas = useRotina((s) => s.entregas);
  const usuarioAtual = useAuth((s) => s.usuarioAtual);

  const [periodo, setPeriodo] = useState<PeriodoRetrospectiva>('semana');
  const [estiloId, setEstiloId] = useState<EstiloWrapped['id']>('wrapped');
  const [telaCheia, setTelaCheia] = useState(false);
  const [simularCheio, setSimularCheio] = useState(false);
  const [status, setStatus] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [exportando, setExportando] = useState(false);

  const cardRef = useRef<ComponentRef<typeof View>>(null);

  const estilo = ESTILOS.find((e) => e.id === estiloId) ?? ESTILOS[0];
  const dadosReais = gerarDadosRetrospectiva({ eventosXp, entregas, periodo });
  const dados = simularCheio
    ? { ...EXEMPLO_WRAPPED, periodo, rotuloPeriodo: dadosReais.rotuloPeriodo }
    : dadosReais;
  const nomeUsuario = usuarioAtual?.nome ? usuarioAtual.nome.split(' ')[0] : 'meu.ritmo';

  const compartilharStories = async () => {
    if (exportando) return;
    setStatus(null);
    setExportando(true);
    try {
      if (Platform.OS === 'web') {
        const modoWeb = await compartilharOuBaixarWeb(dados, estilo, nomeUsuario);
        setStatus({
          tipo: 'sucesso',
          texto:
            modoWeb === 'shared'
              ? 'Imagem compartilhada!'
              : 'Imagem 1080×1920 baixada! É só postar nos Stories ou Status.',
        });
        return;
      }

      const uri = await captureRef(cardRef, { format: 'png', quality: 1 });
      const podeCompartilhar = await Sharing.isAvailableAsync();
      if (!podeCompartilhar) {
        setStatus({
          tipo: 'erro',
          texto: 'Compartilhamento indisponível neste aparelho. Use o modo tela cheia para print.',
        });
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'Compartilhar no WhatsApp, Instagram Stories...',
      });
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        return;
      }
      setStatus({
        tipo: 'erro',
        texto: 'Não foi possível gerar a imagem. Toque em "Tela cheia" para tirar print.',
      });
    } finally {
      setExportando(false);
    }
  };

  const compartilharWhatsAppTexto = async () => {
    const mensagem = [
      `*LifeOs · ${dados.rotuloPeriodo}*`,
      `${dados.tempoFormatado} dedicados em mim (${dados.diasAtivos} dias ativos)`,
      `${dados.estudosFeitos} estudos · ${dados.treinosFeitos} treinos`,
      `Vibe: *${dados.vibeTitulo}* · Destaque: *${dados.destaquePrincipal}*`,
      `_${dados.fraseDestaque}_`,
    ].join('\n');
    const url = `https://wa.me/?text=${encodeURIComponent(mensagem)}`;
    try {
      const pode = await Linking.canOpenURL(url);
      if (pode) await Linking.openURL(url);
      else setStatus({ tipo: 'erro', texto: 'WhatsApp não disponível para abrir este link.' });
    } catch {
      setStatus({ tipo: 'erro', texto: 'Não foi possível abrir o WhatsApp.' });
    }
  };

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top', 'bottom']}>
      {!telaCheia ? (
        <View style={styles.topoControles}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar retrospectiva"
            onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace('/');
            }}
            style={styles.btnTopo}>
            <Ionicons name="close" size={24} color={tema.textSecondary} />
          </Pressable>
          <ThemedText type="smallBold">Seu Resumo</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir em tela cheia"
            onPress={() => setTelaCheia(true)}
            style={styles.btnTopo}>
            <Ionicons name="expand-outline" size={22} color={tema.text} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[styles.scroll, telaCheia && styles.scrollCheio]}
        showsVerticalScrollIndicator={false}>
        {!telaCheia ? (
          <View style={styles.filtros}>
            <SegmentedControl opcoes={PERIODOS} valor={periodo} aoMudar={setPeriodo} />

            <View style={styles.linhaTemas}>
              {ESTILOS.map((est) => {
                const ativo = est.id === estiloId;
                return (
                  <Pressable
                    key={est.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: ativo }}
                    onPress={() => setEstiloId(est.id)}
                    style={[
                      styles.pillTema,
                      {
                        backgroundColor: est.cartao,
                        borderColor: ativo ? est.principal : est.borda,
                      },
                    ]}>
                    <View style={[styles.pontoCor, { backgroundColor: est.principal }]} />
                    <ThemedText style={{ fontSize: 12, color: '#F8FAFC' }}>{est.rotulo}</ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* CARD 9:16 ESTILO SPOTIFY WRAPPED */}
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
            <View style={[styles.orbeTopo, { backgroundColor: `${estilo.principal}24` }]} />
            <View style={[styles.orbeBase, { backgroundColor: `${estilo.secundaria}20` }]} />

            {/* Topo */}
            <View style={styles.storyTopo}>
              <View style={styles.storyMarca}>
                <View style={[styles.storyIcone, { backgroundColor: `${estilo.principal}28` }]}>
                  <Ionicons name="pulse" size={18} color={estilo.principal} />
                </View>
                <View>
                  <ThemedText style={styles.storyLogo}>LifeOs</ThemedText>
                  <ThemedText style={[styles.storyPeriodo, { color: estilo.principal }]}>
                    {dados.rotuloPeriodo}
                  </ThemedText>
                </View>
              </View>
              <ThemedText style={styles.storyUser}>@{nomeUsuario.toLowerCase()}</ThemedText>
            </View>

            {/* Hero Tempo em você */}
            <View style={styles.storyHero}>
              <ThemedText style={[styles.heroTag, { color: estilo.secundaria }]}>
                TEMPO DEDICADO EM VOCÊ
              </ThemedText>
              <ThemedText style={[styles.heroNumero, { color: estilo.principal }]}>
                {dados.tempoFormatado}
              </ThemedText>
              <ThemedText style={styles.heroSub}>
                em {dados.diasAtivos} {dados.diasAtivos === 1 ? 'dia no ritmo' : 'dias no ritmo'}
              </ThemedText>
              <ThemedText style={styles.storyFrase}>{dados.fraseDestaque}</ThemedText>
            </View>

            {/* Top 3 estilo Spotify Wrapped */}
            <View style={styles.listaTop}>
              <LinhaWrapped
                numero="01"
                rotulo="SEU DESTAQUE"
                valor={dados.destaquePrincipal}
                cor={estilo.principal}
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
              <LinhaWrapped
                numero="02"
                rotulo="ESTUDOS & TREINOS"
                valor={`${dados.estudosFeitos} estudos · ${dados.treinosFeitos} treinos`}
                cor={estilo.secundaria}
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
              <LinhaWrapped
                numero="03"
                rotulo="SUA VIBE"
                valor={dados.vibeTitulo}
                cor={estilo.terciaria}
                fundo={estilo.cartao}
                borda={estilo.borda}
              />
            </View>

            {/* Rodapé editorial */}
            <View
              style={[
                styles.storyResumo,
                { backgroundColor: estilo.cartao, borderColor: estilo.borda },
              ]}>
              <View style={styles.statBox}>
                <ThemedText style={styles.statLabel}>SEQUÊNCIA</ThemedText>
                <ThemedText style={[styles.statVal, { color: estilo.principal }]}>
                  {dados.sequenciaDias}d
                </ThemedText>
              </View>
              <View style={styles.statBox}>
                <ThemedText style={styles.statLabel}>DIAS LEVES</ThemedText>
                <ThemedText style={[styles.statVal, { color: estilo.secundaria }]}>
                  {dados.diasModoAdaptado}d
                </ThemedText>
              </View>
              <View style={styles.statBox}>
                <ThemedText style={styles.statLabel}>ENTREGAS</ThemedText>
                <ThemedText style={[styles.statVal, { color: estilo.terciaria }]}>
                  {dados.entregasConcluidas}
                </ThemedText>
              </View>
            </View>

            <ThemedText style={styles.storyRodape}>Seu ritmo, do seu jeito · lifeos.app</ThemedText>
          </View>
        </Pressable>

        {!telaCheia ? (
          <View style={styles.acoes}>
            {dadosReais.totalMinutos === 0 ? (
              <Botao
                icone={simularCheio ? 'refresh-outline' : 'sparkles-outline'}
                rotulo={
                  simularCheio ? 'Voltar para meus dados reais' : 'Pré-visualizar semana cheia'
                }
                variante="ghost"
                onPress={() => setSimularCheio((v) => !v)}
              />
            ) : null}
            {status ? <StatusBanner tipo={status.tipo} mensagem={status.texto} /> : null}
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

function LinhaWrapped({
  numero,
  rotulo,
  valor,
  cor,
  fundo,
  borda,
}: {
  numero: string;
  rotulo: string;
  valor: string;
  cor: string;
  fundo: string;
  borda: string;
}) {
  return (
    <View style={[styles.topBox, { backgroundColor: fundo, borderColor: borda }]}>
      <ThemedText style={[styles.topNumero, { color: cor }]}>{numero}</ThemedText>
      <View style={styles.topTextoWrap}>
        <ThemedText style={styles.topRotulo}>{rotulo}</ThemedText>
        <ThemedText style={styles.topValor} numberOfLines={1}>
          {valor}
        </ThemedText>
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
    paddingVertical: Spacing.one,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  btnTopo: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
  linhaTemas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.two },
  pillTema: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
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
    width: 250,
    height: 250,
    borderRadius: 125,
    top: -80,
    right: -60,
  },
  orbeBase: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    bottom: -70,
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
  storyLogo: { fontSize: 16, fontWeight: '800', color: '#F8FAFC' },
  storyPeriodo: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  storyUser: { fontSize: 12, color: '#94A3B8', fontWeight: '600' },
  storyHero: { gap: 4 },
  heroTag: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  heroNumero: { fontSize: 48, lineHeight: 54, fontWeight: '900', letterSpacing: -1.5 },
  heroSub: { fontSize: 16, fontWeight: '700', color: '#F8FAFC' },
  storyFrase: { fontSize: 12.5, lineHeight: 17, color: '#CBD5E1', marginTop: 2 },
  listaTop: { gap: 8 },
  topBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  topNumero: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5, width: 32 },
  topTextoWrap: { flex: 1, gap: 1 },
  topRotulo: { fontSize: 11, fontWeight: '700', color: '#94A3B8', letterSpacing: 0.7 },
  topValor: { fontSize: 15, fontWeight: '800', color: '#F8FAFC' },
  storyResumo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  statBox: { gap: 2 },
  statLabel: { fontSize: 11, fontWeight: '700', color: '#94A3B8', letterSpacing: 0.5 },
  statVal: { fontSize: 19, fontWeight: '800' },
  storyRodape: { fontSize: 10, color: '#94A3B8', textAlign: 'center' },
  acoes: { gap: Spacing.two },
  centro: { textAlign: 'center' },
});
