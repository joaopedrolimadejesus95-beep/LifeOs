import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao, Cartao, SegmentedControl, StatusBanner } from '@/components/cartao';
import { ModalLgpd } from '@/components/modal-lgpd';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { lerConsentimentoLgpd, salvarConsentimentoLgpd } from '@/lib/lgpd';
import { supabaseConfigurado } from '@/lib/supabase';
import { useAuth } from '@/stores/auth';

type ModoAuth = 'entrar' | 'cadastro';

const MODOS_AUTH: readonly { id: ModoAuth; rotulo: string }[] = [
  { id: 'entrar', rotulo: 'Entrar' },
  { id: 'cadastro', rotulo: 'Criar conta' },
];

export default function LoginScreen() {
  const tema = useTheme();
  const {
    contasSalvas,
    erro,
    limparErro,
    cadastrarComEmail,
    solicitarCodigoPorEmail,
    confirmarCadastroComCodigo,
    entrarComEmail,
    entrarComGoogle,
    entrarModoDemo,
  } = useAuth();

  const [modo, setModo] = useState<ModoAuth>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState('');
  const [etapaCodigo, setEtapaCodigo] = useState(false);
  const [codigoSimulado, setCodigoSimulado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Modal do Google no modo demonstração
  const [modalGoogle, setModalGoogle] = useState(false);
  const [googleNome, setGoogleNome] = useState('João Pedro');
  const [googleEmail, setGoogleEmail] = useState('joaopedro@gmail.com');

  // Consentimento LGPD
  const [aceitouLgpd, setAceitouLgpd] = useState(false);
  const [autorizouIa, setAutorizouIa] = useState(true);
  const [erroLgpd, setErroLgpd] = useState<string | null>(null);
  const [modalLgpdAberto, setModalLgpdAberto] = useState(false);
  const [acaoPendenteLgpd, setAcaoPendenteLgpd] = useState<'google' | 'demo' | null>(null);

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
    {
      backgroundColor: tema.background,
      color: tema.text,
      borderColor: tema.border,
    },
  ];

  const trocarModo = (novoModo: ModoAuth) => {
    limparErro();
    setErroLgpd(null);
    setModo(novoModo);
    setEtapaCodigo(false);
    setCodigo('');
    setCodigoSimulado(null);
  };

  const enviarFormulario = async () => {
    if (ocupado) return;
    setErroLgpd(null);
    if (modo === 'cadastro' && !aceitouLgpd) {
      setErroLgpd('Aceite os Termos de Uso e a Política de Privacidade (LGPD) para criar sua conta.');
      return;
    }
    setOcupado(true);
    try {
      if (modo === 'entrar') {
        await entrarComEmail(email, senha);
        return;
      }

      await salvarConsentimentoLgpd(autorizouIa);

      if (supabaseConfigurado) {
        await cadastrarComEmail(nome, email, senha);
        return;
      }

      if (!etapaCodigo) {
        if (nome.trim().length < 2) {
          setErroLgpd('Informe seu nome (mínimo 2 letras).');
          return;
        }
        if (!email.trim().includes('@') || !email.trim().includes('.')) {
          setErroLgpd('Informe um e-mail válido.');
          return;
        }
        if (senha.length < 4) {
          setErroLgpd('A senha precisa ter pelo menos 4 caracteres.');
          return;
        }
        const res = await solicitarCodigoPorEmail(email);
        if (res.enviado) {
          setEtapaCodigo(true);
          setCodigoSimulado(res.codigoDemo ?? null);
        }
        return;
      }

      await confirmarCadastroComCodigo({ nome, email, senha, codigo });
    } finally {
      setOcupado(false);
    }
  };

  const reenviarCodigo = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const res = await solicitarCodigoPorEmail(email);
      if (res.enviado) setCodigoSimulado(res.codigoDemo ?? null);
    } finally {
      setOcupado(false);
    }
  };

  const executarGoogle = async () => {
    if (supabaseConfigurado) {
      setOcupado(true);
      try {
        await entrarComGoogle();
      } finally {
        setOcupado(false);
      }
      return;
    }
    limparErro();
    setModalGoogle(true);
  };

  const clicarGoogle = async () => {
    limparErro();
    setErroLgpd(null);
    if (!aceitouLgpd) {
      setAcaoPendenteLgpd('google');
      setModalLgpdAberto(true);
      return;
    }
    await salvarConsentimentoLgpd(autorizouIa);
    await executarGoogle();
  };

  const clicarDemo = async () => {
    setErroLgpd(null);
    if (!aceitouLgpd) {
      setAcaoPendenteLgpd('demo');
      setModalLgpdAberto(true);
      return;
    }
    await salvarConsentimentoLgpd(autorizouIa);
    await entrarModoDemo();
  };

  const aceitarLgpdNoModal = async () => {
    setAceitouLgpd(true);
    setErroLgpd(null);
    await salvarConsentimentoLgpd(autorizouIa);
    const pendente = acaoPendenteLgpd;
    setAcaoPendenteLgpd(null);
    setModalLgpdAberto(false);
    if (pendente === 'google') await executarGoogle();
    else if (pendente === 'demo') await entrarModoDemo();
  };

  const confirmarGoogleDemo = async (dados?: { nome: string; email: string }) => {
    setOcupado(true);
    try {
      const ok = await entrarComGoogle(dados ?? { nome: googleNome, email: googleEmail });
      if (ok) setModalGoogle(false);
    } finally {
      setOcupado(false);
    }
  };

  const contasGoogle = contasSalvas.filter((c) => c.provedor === 'google');

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.conteudo}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.marca}>
            <View
              style={[
                styles.iconeMarca,
                { backgroundColor: tema.backgroundElement, borderColor: tema.border },
              ]}>
              <Image
                source={require('../../assets/images/brand-pulso.png')}
                style={styles.imagemMarca}
                resizeMode="contain"
              />
            </View>
            <ThemedText type="pageTitle" style={styles.logo}>
              LifeOs
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary" style={styles.centro}>
              Estudos e treinos adaptados ao seu trabalho e à sua energia
            </ThemedText>
          </View>

          <Cartao>
            <SegmentedControl opcoes={MODOS_AUTH} valor={modo} aoMudar={trocarModo} />

            {etapaCodigo ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  Enviamos um código de 6 dígitos para{' '}
                  <ThemedText type="smallBold">{email}</ThemedText>.
                </ThemedText>

                {codigoSimulado ? (
                  <View
                    style={[
                      styles.caixaDemoEmail,
                      { backgroundColor: tema.accentSoft, borderColor: tema.accent },
                    ]}>
                    <Ionicons name="mail-open-outline" size={18} color={tema.accentText} />
                    <ThemedText type="caption" style={styles.flex1}>
                      E-mail simulado: seu código é{' '}
                      <ThemedText type="smallBold" style={{ color: tema.accentText }}>
                        {codigoSimulado}
                      </ThemedText>
                    </ThemedText>
                  </View>
                ) : null}

                <TextInput
                  value={codigo}
                  onChangeText={setCodigo}
                  placeholder="000000"
                  placeholderTextColor={tema.textSecondary}
                  keyboardType="numeric"
                  maxLength={6}
                  onSubmitEditing={() => void enviarFormulario()}
                  style={[estiloInput, styles.inputCodigo]}
                />

                {erroLgpd || erro ? (
                  <StatusBanner tipo="erro" mensagem={erroLgpd || erro || ''} />
                ) : null}

                <Botao
                  icone="checkmark"
                  rotulo={ocupado ? 'Verificando...' : 'Confirmar código'}
                  desabilitado={ocupado}
                  onPress={() => void enviarFormulario()}
                />

                <View style={styles.linhaAcoes}>
                  <View style={styles.flex1}>
                    <Botao
                      rotulo="Reenviar"
                      variante="secundario"
                      onPress={() => void reenviarCodigo()}
                    />
                  </View>
                  <View style={styles.flex1}>
                    <Botao
                      rotulo="Voltar"
                      variante="ghost"
                      onPress={() => {
                        setEtapaCodigo(false);
                        limparErro();
                      }}
                    />
                  </View>
                </View>
              </>
            ) : (
              <>
                {modo === 'cadastro' ? (
                  <TextInput
                    value={nome}
                    onChangeText={setNome}
                    placeholder="Seu nome"
                    placeholderTextColor={tema.textSecondary}
                    style={estiloInput}
                  />
                ) : null}

                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="E-mail"
                  placeholderTextColor={tema.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={estiloInput}
                />

                <TextInput
                  value={senha}
                  onChangeText={setSenha}
                  placeholder={
                    supabaseConfigurado && modo === 'cadastro'
                      ? 'Senha (mín. 6 caracteres)'
                      : 'Senha (mín. 4 caracteres)'
                  }
                  placeholderTextColor={tema.textSecondary}
                  secureTextEntry
                  onSubmitEditing={() => void enviarFormulario()}
                  style={estiloInput}
                />

                <View style={styles.lgpdBox}>
                  {modo === 'cadastro' ? (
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
                  ) : null}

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
                      Autorizar assistente Gemini IA a usar minha rotina (opcional)
                    </ThemedText>
                  </Pressable>
                </View>

                {erroLgpd || erro ? (
                  <StatusBanner tipo="erro" mensagem={erroLgpd || erro || ''} />
                ) : null}

                <Botao
                  rotulo={
                    ocupado ? 'Aguarde...' : modo === 'entrar' ? 'Entrar' : 'Criar conta'
                  }
                  desabilitado={ocupado}
                  onPress={() => void enviarFormulario()}
                />
              </>
            )}

            <View style={styles.divisorRow}>
              <View style={[styles.divisorLinha, { backgroundColor: tema.border }]} />
              <ThemedText type="caption" themeColor="textSecondary">
                ou
              </ThemedText>
              <View style={[styles.divisorLinha, { backgroundColor: tema.border }]} />
            </View>

            <Botao
              icone="logo-google"
              rotulo="Continuar com Google"
              variante="secundario"
              desabilitado={ocupado}
              onPress={() => void clicarGoogle()}
            />
          </Cartao>

          <Botao
            icone="phone-portrait-outline"
            rotulo="Explorar sem cadastro"
            variante="ghost"
            onPress={() => void clicarDemo()}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setAcaoPendenteLgpd(null);
              setModalLgpdAberto(true);
            }}
            style={styles.linkTermosRodape}>
            <ThemedText type="caption" themeColor="textSecondary">
              Ler Termos de Uso e Privacidade (LGPD)
            </ThemedText>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <ModalLgpd
        visivel={modalLgpdAberto}
        aoFechar={() => {
          setAcaoPendenteLgpd(null);
          setModalLgpdAberto(false);
        }}
        aoAceitar={() => void aceitarLgpdNoModal()}
        rotuloAceitar={acaoPendenteLgpd ? 'Aceitar e continuar' : 'Concordo com os termos'}
      />

      {/* Modal Google Demonstração */}
      <Modal
        visible={modalGoogle}
        transparent
        animationType="slide"
        onRequestClose={() => setModalGoogle(false)}>
        <KeyboardAvoidingView
          style={styles.modalFundo}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={styles.flex1} onPress={() => setModalGoogle(false)} />
          <SafeAreaView
            edges={['bottom']}
            style={[
              styles.modalCard,
              { backgroundColor: tema.backgroundElement, borderColor: tema.border },
            ]}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalConteudo}>
              <View style={styles.modalTopo}>
                <Ionicons name="logo-google" size={20} color={tema.text} />
                <ThemedText type="smallBold">Conta Google (Demonstração)</ThemedText>
              </View>

              {contasGoogle.length > 0 ? (
                <View style={{ gap: Spacing.two }}>
                  <ThemedText type="caption" themeColor="textSecondary">
                    Contas recentes:
                  </ThemedText>
                  {contasGoogle.map((c) => (
                    <Pressable
                      key={c.id}
                      accessibilityRole="button"
                      onPress={() => void confirmarGoogleDemo({ nome: c.nome, email: c.email })}
                      style={[
                        styles.contaItem,
                        { backgroundColor: tema.background, borderColor: tema.border },
                      ]}>
                      <Ionicons name="person-circle-outline" size={22} color={tema.accentText} />
                      <View style={styles.flex1}>
                        <ThemedText type="smallBold">{c.nome}</ThemedText>
                        <ThemedText type="caption" themeColor="textSecondary">
                          {c.email}
                        </ThemedText>
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <TextInput
                value={googleNome}
                onChangeText={setGoogleNome}
                placeholder="Nome na conta Google"
                placeholderTextColor={tema.textSecondary}
                style={estiloInput}
              />
              <TextInput
                value={googleEmail}
                onChangeText={setGoogleEmail}
                placeholder="seuemail@gmail.com"
                placeholderTextColor={tema.textSecondary}
                keyboardType="email-address"
                autoCapitalize="none"
                style={estiloInput}
              />
              {erro ? <StatusBanner tipo="erro" mensagem={erro} /> : null}
              <Botao
                icone="logo-google"
                rotulo="Entrar com esta conta"
                desabilitado={ocupado}
                onPress={() => void confirmarGoogleDemo()}
              />
              <Botao
                rotulo="Cancelar"
                variante="ghost"
                onPress={() => {
                  limparErro();
                  setModalGoogle(false);
                }}
              />
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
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
    gap: Spacing.md,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  marca: { alignItems: 'center', gap: Spacing.one, marginBottom: Spacing.one },
  iconeMarca: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  imagemMarca: { width: 38, height: 38 },
  logo: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  centro: { textAlign: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  inputCodigo: {
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 6,
  },
  caixaDemoEmail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  linhaAcoes: { flexDirection: 'row', gap: Spacing.two },
  divisorRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  divisorLinha: { flex: 1, height: 1 },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderWidth: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    maxHeight: '85%',
  },
  modalConteudo: {
    padding: Spacing.three,
    gap: Spacing.md,
  },
  modalTopo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  lgpdBox: { gap: Spacing.one },
  checkLinha: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  linkTermosRodape: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  contaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 48,
    padding: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
});
