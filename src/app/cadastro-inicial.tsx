import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao, Cartao, StatusBanner } from '@/components/cartao';
import { ModalLgpd } from '@/components/modal-lgpd';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { lerConsentimentoLgpd, salvarConsentimentoLgpd } from '@/lib/lgpd';
import { agendarRitualFimExpediente } from '@/lib/notificacoes';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

type TreinoPreset = {
  id: string;
  nome: string;
  duracaoCompleta: number;
  duracaoExpress: number;
  dias: number[];
};

const PRESETS_TREINO: TreinoPreset[] = [
  { id: 'musculacao', nome: 'Musculação', duracaoCompleta: 50, duracaoExpress: 20, dias: [1, 3, 5] },
  { id: 'corrida', nome: 'Corrida', duracaoCompleta: 40, duracaoExpress: 18, dias: [2, 4] },
  { id: 'pilates', nome: 'Pilates', duracaoCompleta: 45, duracaoExpress: 15, dias: [2, 5] },
  { id: 'caminhada', nome: 'Caminhada', duracaoCompleta: 30, duracaoExpress: 15, dias: [0, 3, 6] },
];

const DIAS_UTEIS = [
  { dia: 1, rotulo: 'Seg' },
  { dia: 2, rotulo: 'Ter' },
  { dia: 3, rotulo: 'Qua' },
  { dia: 4, rotulo: 'Qui' },
  { dia: 5, rotulo: 'Sex' },
];

export default function CadastroInicialScreen() {
  const tema = useTheme();
  const usuarioAtual = useAuth((s) => s.usuarioAtual);
  const {
    aplicarHorarioPadraoSemana,
    adicionarTreino,
    adicionarMateria,
    adicionarPreferencia,
    marcarOnboardingConcluido,
  } = useRotina();

  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [salvando, setSalvando] = useState(false);
  const [erroPasso1, setErroPasso1] = useState<string | null>(null);

  // Passo 1 · Trabalho
  const [temTrabalhoFixo, setTemTrabalhoFixo] = useState(true);
  const [inicioTrab, setInicioTrab] = useState('08:00');
  const [fimTrab, setFimTrab] = useState('17:00');
  const [deslocamento, setDeslocamento] = useState('30');
  const [diasPesados, setDiasPesados] = useState<number[]>([2, 4]);

  // Passo 2 · Treinos e Matérias
  const [treinosSelecionados, setTreinosSelecionados] = useState<string[]>(['musculacao']);
  const [treinoExtra, setTreinoExtra] = useState('');
  const [materiaInput, setMateriaInput] = useState('');
  const [materiasLista, setMateriasLista] = useState<string[]>([]);

  // Passo 3 · Gosto Musical + LGPD
  const [gostoMusical, setGostoMusical] = useState('');
  const [aceitouLgpd, setAceitouLgpd] = useState(false);
  const [autorizouIa, setAutorizouIa] = useState(true);
  const [erroLgpd, setErroLgpd] = useState<string | null>(null);
  const [modalLgpdAberto, setModalLgpdAberto] = useState(false);

  useEffect(() => {
    void lerConsentimentoLgpd().then((c) => {
      if (c?.aceito) {
        setAceitouLgpd(true);
        setAutorizouIa(c.autorizouIa);
      }
    });
  }, []);

  const estiloInput = [
    styles.input,
    { backgroundColor: tema.background, color: tema.text, borderColor: tema.border },
  ];

  const alternarDiaPesado = (dia: number) => {
    setDiasPesados((atual) =>
      atual.includes(dia) ? atual.filter((d) => d !== dia) : [...atual, dia]
    );
  };

  const alternarTreinoPreset = (id: string) => {
    setTreinosSelecionados((atual) =>
      atual.includes(id) ? atual.filter((t) => t !== id) : [...atual, id]
    );
  };

  const adicionarMateriaNaLista = () => {
    const limpa = materiaInput.trim();
    if (!limpa) return;
    if (!materiasLista.some((m) => m.toLowerCase() === limpa.toLowerCase())) {
      setMateriasLista((prev) => [...prev, limpa]);
    }
    setMateriaInput('');
  };

  const avancarPasso1 = () => {
    setErroPasso1(null);
    if (temTrabalhoFixo) {
      const reHora = /^(\d{2}):(\d{2})$/;
      const mIni = inicioTrab.trim().match(reHora);
      const mFim = fimTrab.trim().match(reHora);
      if (
        !mIni ||
        !mFim ||
        Number(mIni[1]) > 23 ||
        Number(mIni[2]) > 59 ||
        Number(mFim[1]) > 23 ||
        Number(mFim[2]) > 59
      ) {
        setErroPasso1('Informe início e fim no formato HH:MM (ex.: 08:00 e 17:00).');
        return;
      }
      const desl = Number(deslocamento.trim());
      if (!Number.isInteger(desl) || desl < 0 || desl > 300) {
        setErroPasso1('Informe o tempo de volta em minutos inteiros (0 a 300).');
        return;
      }
    }
    setPasso(2);
  };

  const concluirOnboarding = async () => {
    if (salvando) return;
    if (!aceitouLgpd) {
      setErroLgpd('Confirme o aceite dos Termos de Uso e Política LGPD antes de continuar.');
      return;
    }

    setSalvando(true);
    try {
      await salvarConsentimentoLgpd(autorizouIa);

      if (temTrabalhoFixo) {
        const fimLimpo = fimTrab.trim() || '17:00';
        aplicarHorarioPadraoSemana(
          inicioTrab.trim() || '08:00',
          fimLimpo,
          Math.max(0, Number(deslocamento) || 0),
          diasPesados
        );
        await agendarRitualFimExpediente(fimLimpo);
      }

      for (const presetId of treinosSelecionados) {
        const preset = PRESETS_TREINO.find((p) => p.id === presetId);
        if (preset) {
          adicionarTreino({
            nome: preset.nome,
            duracao_completa: preset.duracaoCompleta,
            duracao_express: preset.duracaoExpress,
            dias_semana: preset.dias,
          });
        }
      }

      if (treinoExtra.trim()) {
        adicionarTreino({
          nome: treinoExtra.trim(),
          duracao_completa: 45,
          duracao_express: 20,
          dias_semana: [1, 3, 5],
        });
      }

      const materiaPendente = materiaInput.trim();
      const todasMaterias = materiaPendente
        ? Array.from(new Set([...materiasLista, materiaPendente]))
        : materiasLista;
      todasMaterias.forEach((nome, idx) => {
        adicionarMateria({ nome, prioridade: idx === 0 ? 3 : 2 });
      });

      if (gostoMusical.trim()) {
        adicionarPreferencia(`Gosto musical: ${gostoMusical.trim()}`);
      }

      marcarOnboardingConcluido();
      router.replace('/');
    } finally {
      setSalvando(false);
    }
  };

  const pularPara = (destino: '/' | '/chat') => {
    marcarOnboardingConcluido();
    router.replace(destino);
  };

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.conteudo}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.barraTopo}>
            <ThemedText type="sectionLabel" themeColor="textSecondary">
              Cadastro inicial · Passo {passo} de 3
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pular cadastro inicial"
              onPress={() => pularPara('/')}
              style={styles.btnPular}>
              <ThemedText type="caption" themeColor="textSecondary" style={{ fontWeight: '600' }}>
                Pular
              </ThemedText>
            </Pressable>
          </View>

          <View style={styles.linhaProgresso}>
            {[1, 2, 3].map((n) => (
              <View
                key={n}
                style={[
                  styles.tracoProgresso,
                  { backgroundColor: n <= passo ? tema.accent : tema.backgroundSelected },
                ]}
              />
            ))}
          </View>

          <View style={styles.topoTexto}>
            <ThemedText type="pageTitle">
              {passo === 1
                ? `Olá${usuarioAtual?.nome ? `, ${usuarioAtual.nome.split(' ')[0]}` : ''}! Como é seu trabalho?`
                : passo === 2
                  ? 'Quais treinos e estudos quer manter?'
                  : 'Gosto musical e privacidade'}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {passo === 1
                ? 'Calculamos suas janelas livres e adaptamos as metas nos dias cansativos.'
                : passo === 2
                  ? 'Escolha os principais agora — você pode alterar depois em Semana ou Conversar.'
                  : 'Personalize playlists do Spotify e confirme suas permissões LGPD.'}
            </ThemedText>
          </View>

          {passo === 1 ? (
            <Cartao>
              <View style={styles.linhaToggle}>
                <View style={styles.flex1}>
                  <ThemedText type="smallBold">Horário fixo de trabalho (Seg–Sex)</ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    Desligue se estiver de férias ou agenda livre
                  </ThemedText>
                </View>
                <Switch
                  value={temTrabalhoFixo}
                  onValueChange={setTemTrabalhoFixo}
                  trackColor={{ false: tema.backgroundSelected, true: tema.accent }}
                  thumbColor={tema.onAccent}
                />
              </View>

              {temTrabalhoFixo ? (
                <>
                  <View style={styles.linhaInputs}>
                    <View style={styles.colInput}>
                      <ThemedText type="caption" themeColor="textSecondary">
                        Início
                      </ThemedText>
                      <TextInput value={inicioTrab} onChangeText={setInicioTrab} style={estiloInput} />
                    </View>
                    <View style={styles.colInput}>
                      <ThemedText type="caption" themeColor="textSecondary">
                        Fim
                      </ThemedText>
                      <TextInput value={fimTrab} onChangeText={setFimTrab} style={estiloInput} />
                    </View>
                    <View style={styles.colInput}>
                      <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                        Volta (min)
                      </ThemedText>
                      <TextInput
                        value={deslocamento}
                        onChangeText={setDeslocamento}
                        keyboardType="numeric"
                        style={estiloInput}
                      />
                    </View>
                  </View>

                  <ThemedText type="caption" themeColor="textSecondary">
                    Dias mais pesados:
                  </ThemedText>
                  <View style={styles.chipsWrap}>
                    {DIAS_UTEIS.map((d) => {
                      const ativo = diasPesados.includes(d.dia);
                      return (
                        <Pressable
                          key={d.dia}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: ativo }}
                          onPress={() => alternarDiaPesado(d.dia)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: ativo ? tema.accentSoft : tema.background,
                              borderColor: ativo ? tema.accent : tema.border,
                            },
                          ]}>
                          <ThemedText
                            type="caption"
                            style={{ color: ativo ? tema.accentText : tema.textSecondary, fontWeight: '600' }}>
                            {d.rotulo}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {erroPasso1 ? <StatusBanner tipo="erro" mensagem={erroPasso1} /> : null}
              <Botao icone="arrow-forward" rotulo="Continuar" onPress={avancarPasso1} />
            </Cartao>
          ) : null}

          {passo === 2 ? (
            <Cartao>
              <ThemedText type="smallBold">Treinos que costuma fazer</ThemedText>
              <View style={styles.chipsWrap}>
                {PRESETS_TREINO.map((p) => {
                  const ativo = treinosSelecionados.includes(p.id);
                  return (
                    <Pressable
                      key={p.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: ativo }}
                      onPress={() => alternarTreinoPreset(p.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: ativo ? tema.accentSoft : tema.background,
                          borderColor: ativo ? tema.accent : tema.border,
                        },
                      ]}>
                      <Ionicons
                        name={ativo ? 'checkmark-circle' : 'add-circle-outline'}
                        size={15}
                        color={ativo ? tema.accentText : tema.textSecondary}
                      />
                      <ThemedText
                        type="caption"
                        style={{ color: ativo ? tema.text : tema.textSecondary, fontWeight: '600' }}>
                        {p.nome} ({p.duracaoCompleta}m)
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                value={treinoExtra}
                onChangeText={setTreinoExtra}
                placeholder="Outro treino opcional (ex.: Natação)"
                placeholderTextColor={tema.textSecondary}
                style={estiloInput}
              />

              <View style={[styles.divisorSecao, { borderTopColor: tema.border }]}>
                <ThemedText type="smallBold">Matérias ou metas de estudo</ThemedText>
                <View style={styles.linhaAdd}>
                  <TextInput
                    value={materiaInput}
                    onChangeText={setMateriaInput}
                    placeholder="Ex.: Cálculo II, Inglês, Python..."
                    placeholderTextColor={tema.textSecondary}
                    onSubmitEditing={adicionarMateriaNaLista}
                    style={[estiloInput, styles.flex1]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Adicionar matéria"
                    onPress={adicionarMateriaNaLista}
                    style={[styles.btnAdd, { backgroundColor: tema.accent }]}>
                    <Ionicons name="add" size={20} color={tema.onAccent} />
                  </Pressable>
                </View>

                {materiasLista.length > 0 ? (
                  <View style={styles.chipsWrap}>
                    {materiasLista.map((mat) => (
                      <Pressable
                        key={mat}
                        accessibilityRole="button"
                        accessibilityLabel={`Remover ${mat}`}
                        onPress={() => setMateriasLista((prev) => prev.filter((m) => m !== mat))}
                        style={[
                          styles.chip,
                          { backgroundColor: tema.background, borderColor: tema.border },
                        ]}>
                        <ThemedText type="caption">{mat}</ThemedText>
                        <Ionicons name="close" size={14} color={tema.textSecondary} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>

              <View style={styles.linhaBotoes}>
                <View style={styles.flex1}>
                  <Botao rotulo="Voltar" variante="secundario" onPress={() => setPasso(1)} />
                </View>
                <View style={styles.flex1}>
                  <Botao icone="arrow-forward" rotulo="Continuar" onPress={() => setPasso(3)} />
                </View>
              </View>
            </Cartao>
          ) : null}

          {passo === 3 ? (
            <Cartao>
              <ThemedText type="smallBold">Seu gosto musical (Spotify + IA)</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                Opcional: ajuda a IA a criar playlists sob medida para estudo e treino.
              </ThemedText>
              <TextInput
                value={gostoMusical}
                onChangeText={setGostoMusical}
                placeholder="Ex.: Lo-fi instrumental pra estudar, rock/trap pra treinar"
                placeholderTextColor={tema.textSecondary}
                style={estiloInput}
              />

              <View style={[styles.divisorSecao, { borderTopColor: tema.border }]}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: aceitouLgpd }}
                  onPress={() => {
                    setAceitouLgpd((v) => !v);
                    setErroLgpd(null);
                  }}
                  style={styles.checkLinha}>
                  <Ionicons
                    name={aceitouLgpd ? 'checkbox' : 'square-outline'}
                    size={21}
                    color={aceitouLgpd ? tema.accentText : tema.textSecondary}
                  />
                  <ThemedText type="caption" style={styles.flex1}>
                    Concordo com os Termos de Uso e Política de Privacidade (LGPD).
                  </ThemedText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setModalLgpdAberto(true)}
                  style={styles.btnVerTermos}>
                  <ThemedText type="linkPrimary">Ler Termos e Política LGPD</ThemedText>
                </Pressable>

                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: autorizouIa }}
                  onPress={() => setAutorizouIa((v) => !v)}
                  style={styles.checkLinha}>
                  <Ionicons
                    name={autorizouIa ? 'checkbox' : 'square-outline'}
                    size={21}
                    color={autorizouIa ? tema.corpo : tema.textSecondary}
                  />
                  <ThemedText type="caption" themeColor="textSecondary" style={styles.flex1}>
                    Autorizar assistente Gemini IA a usar minha rotina como contexto
                  </ThemedText>
                </Pressable>
              </View>

              {erroLgpd ? <StatusBanner tipo="erro" mensagem={erroLgpd} /> : null}

              <View style={styles.linhaBotoes}>
                <View style={styles.btnCol}>
                  <Botao
                    rotulo="Voltar"
                    variante="secundario"
                    desabilitado={salvando}
                    onPress={() => setPasso(2)}
                  />
                </View>
                <View style={styles.btnCol}>
                  <Botao
                    icone="checkmark"
                    rotulo={salvando ? 'Salvando...' : 'Montar rotina'}
                    desabilitado={salvando}
                    onPress={() => void concluirOnboarding()}
                  />
                </View>
              </View>
            </Cartao>
          ) : null}

          <Botao
            icone="chatbubble-ellipses-outline"
            rotulo="Configurar conversando com a IA"
            variante="ghost"
            onPress={() => pularPara('/chat')}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <ModalLgpd
        visivel={modalLgpdAberto}
        aoFechar={() => setModalLgpdAberto(false)}
        aoAceitar={() => {
          setAceitouLgpd(true);
          setErroLgpd(null);
          setModalLgpdAberto(false);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  flex1: { flex: 1 },
  conteudo: {
    flexGrow: 1,
    justifyContent: 'flex-start',
    padding: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.md,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  barraTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  btnPular: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  linhaProgresso: { flexDirection: 'row', gap: Spacing.one },
  tracoProgresso: { flex: 1, height: 4, borderRadius: Radius.pill },
  topoTexto: { gap: Spacing.one, marginBottom: Spacing.one },
  linhaToggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  linhaInputs: { flexDirection: 'row', gap: Spacing.two },
  colInput: { flex: 1, minWidth: 72, gap: 4 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  divisorSecao: { borderTopWidth: 1, paddingTop: Spacing.md, gap: Spacing.two },
  linhaAdd: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  btnAdd: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkLinha: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  btnVerTermos: { minHeight: 44, justifyContent: 'center', paddingLeft: 29 },
  linhaBotoes: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one, flexWrap: 'wrap' },
  btnCol: { flex: 1, minWidth: 132 },
});
