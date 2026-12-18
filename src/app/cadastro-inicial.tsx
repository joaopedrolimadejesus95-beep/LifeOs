import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao, Cartao } from '@/components/cartao';
import { ModalLgpd } from '@/components/modal-lgpd';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  lerConsentimentoLgpd,
  salvarConsentimentoLgpd,
} from '@/lib/lgpd';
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
  { id: 'pilates', nome: 'Pilates / Alongamento', duracaoCompleta: 45, duracaoExpress: 15, dias: [2, 5] },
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

  const concluirOnboarding = async () => {
    if (!aceitouLgpd) {
      setErroLgpd('Confirme o aceite dos Termos de Uso e Política LGPD antes de continuar.');
      return;
    }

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
  };

  const pularPara = (destino: '/' | '/chat') => {
    marcarOnboardingConcluido();
    router.replace(destino);
  };

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.conteudo}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.topo}>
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
            <ThemedText type="small" themeColor="textSecondary">
              Cadastro inicial · Passo {passo} de 3
            </ThemedText>
            <ThemedText style={styles.titulo}>
              {passo === 1
                ? `Olá${usuarioAtual?.nome ? `, ${usuarioAtual.nome.split(' ')[0]}` : ''}! Como é seu trabalho?`
                : passo === 2
                  ? 'Quais treinos e estudos quer manter?'
                  : 'Gosto musical e privacidade'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {passo === 1
                ? 'O LifeOs calcula suas janelas livres e adapta as metas nos dias cansativos.'
                : passo === 2
                  ? 'Escolha os principais — você pode editar ou conversar com a IA depois.'
                  : 'Personalize playlists do Spotify e revise suas permissões LGPD.'}
            </ThemedText>
          </View>

          {passo === 1 ? (
            <Cartao>
              <Pressable
                onPress={() => setTemTrabalhoFixo((v) => !v)}
                style={styles.linhaToggle}>
                <View style={styles.flex1}>
                  <ThemedText type="smallBold">Tenho horário fixo de trabalho (Seg–Sex)</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Desligue se estiver de férias ou com agenda livre
                  </ThemedText>
                </View>
                <Ionicons
                  name={temTrabalhoFixo ? 'toggle' : 'toggle-outline'}
                  size={34}
                  color={temTrabalhoFixo ? tema.accent : tema.textSecondary}
                />
              </Pressable>

              {temTrabalhoFixo ? (
                <>
                  <View style={styles.linhaInputs}>
                    <View style={styles.flex1}>
                      <ThemedText type="small" themeColor="textSecondary">
                        Início
                      </ThemedText>
                      <TextInput value={inicioTrab} onChangeText={setInicioTrab} style={estiloInput} />
                    </View>
                    <View style={styles.flex1}>
                      <ThemedText type="small" themeColor="textSecondary">
                        Fim
                      </ThemedText>
                      <TextInput value={fimTrab} onChangeText={setFimTrab} style={estiloInput} />
                    </View>
                    <View style={styles.flex1}>
                      <ThemedText type="small" themeColor="textSecondary">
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

                  <ThemedText type="small" themeColor="textSecondary">
                    Dias mais pesados (o app já sugere versão express):
                  </ThemedText>
                  <View style={styles.chipsWrap}>
                    {DIAS_UTEIS.map((d) => {
                      const ativo = diasPesados.includes(d.dia);
                      return (
                        <Pressable
                          key={d.dia}
                          onPress={() => alternarDiaPesado(d.dia)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: ativo ? tema.accentSoft : tema.background,
                              borderColor: ativo ? tema.accent : tema.border,
                            },
                          ]}>
                          <ThemedText
                            type="small"
                            style={{ color: ativo ? tema.accent : tema.textSecondary }}>
                            {d.rotulo}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              <Botao icone="arrow-forward" rotulo="Continuar" onPress={() => setPasso(2)} />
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
                        color={ativo ? tema.accent : tema.textSecondary}
                      />
                      <ThemedText
                        type="small"
                        style={{ color: ativo ? tema.text : tema.textSecondary }}>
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

              <ThemedText type="smallBold" style={{ marginTop: Spacing.one }}>
                Matérias ou metas de estudo
              </ThemedText>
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
                  onPress={adicionarMateriaNaLista}
                  style={[styles.btnAdd, { backgroundColor: tema.accent }]}>
                  <Ionicons name="add" size={20} color="#FFFFFF" />
                </Pressable>
              </View>

              {materiasLista.length > 0 ? (
                <View style={styles.chipsWrap}>
                  {materiasLista.map((mat) => (
                    <Pressable
                      key={mat}
                      onPress={() => setMateriasLista((prev) => prev.filter((m) => m !== mat))}
                      style={[
                        styles.chip,
                        { backgroundColor: tema.background, borderColor: tema.border },
                      ]}>
                      <ThemedText type="small">{mat}</ThemedText>
                      <Ionicons name="close" size={14} color={tema.textSecondary} />
                    </Pressable>
                  ))}
                </View>
              ) : null}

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
              <ThemedText type="small" themeColor="textSecondary">
                Opcional: ajuda a IA a criar playlists sob medida para estudo e treino.
              </ThemedText>
              <TextInput
                value={gostoMusical}
                onChangeText={setGostoMusical}
                placeholder="Ex.: Lo-fi instrumental pra estudar, rock/trap pra treinar"
                placeholderTextColor={tema.textSecondary}
                style={estiloInput}
              />

              <View style={[styles.lgpdCard, { backgroundColor: tema.background, borderColor: tema.border }]}>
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
                    size={20}
                    color={aceitouLgpd ? tema.accent : tema.textSecondary}
                  />
                  <ThemedText type="small" style={styles.flex1}>
                    Concordo com os{' '}
                    <ThemedText
                      type="smallBold"
                      style={{ color: tema.accent }}
                      onPress={() => setModalLgpdAberto(true)}>
                      Termos de Uso e Política LGPD
                    </ThemedText>
                    .
                  </ThemedText>
                </Pressable>

                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: autorizouIa }}
                  onPress={() => setAutorizouIa((v) => !v)}
                  style={styles.checkLinha}>
                  <Ionicons
                    name={autorizouIa ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={autorizouIa ? tema.corpo : tema.textSecondary}
                  />
                  <ThemedText type="small" themeColor="textSecondary" style={styles.flex1}>
                    Autorizar assistente Gemini IA a usar minha rotina como contexto
                  </ThemedText>
                </Pressable>
              </View>

              {erroLgpd ? (
                <ThemedText type="small" style={{ color: tema.consistencia }}>
                  {erroLgpd}
                </ThemedText>
              ) : null}

              <View style={styles.linhaBotoes}>
                <View style={styles.flex1}>
                  <Botao rotulo="Voltar" variante="secundario" onPress={() => setPasso(2)} />
                </View>
                <View style={styles.flex1}>
                  <Botao
                    icone="checkmark"
                    rotulo="Montar minha rotina"
                    onPress={() => void concluirOnboarding()}
                  />
                </View>
              </View>
            </Cartao>
          ) : null}

          <View style={styles.rodape}>
            <Botao
              icone="chatbubble-ellipses-outline"
              rotulo="Prefiro configurar conversando com a IA"
              variante="secundario"
              onPress={() => pularPara('/chat')}
            />
            <Botao rotulo="Pular por agora" variante="ghost" onPress={() => pularPara('/')} />
          </View>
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
    justifyContent: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  topo: { gap: Spacing.one },
  linhaProgresso: { flexDirection: 'row', gap: Spacing.one, marginBottom: Spacing.one },
  tracoProgresso: { flex: 1, height: 5, borderRadius: 4 },
  titulo: { fontSize: 26, lineHeight: 32, fontWeight: 700, letterSpacing: -0.4 },
  linhaToggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  linhaInputs: { flexDirection: 'row', gap: Spacing.two },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  linhaAdd: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  btnAdd: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lgpdCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.two,
    gap: Spacing.two,
  },
  checkLinha: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  linhaBotoes: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  rodape: { gap: Spacing.one },
});
