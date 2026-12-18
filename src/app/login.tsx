import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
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

import { Botao, Cartao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabaseConfigurado } from '@/lib/supabase';
import { useAuth } from '@/stores/auth';

type ModoAuth = 'entrar' | 'cadastro' | 'codigo';

export default function LoginScreen() {
  const tema = useTheme();
  const {
    contasSalvas,
    erro,
    limparErro,
    solicitarCodigoPorEmail,
    confirmarCadastroComCodigo,
    entrarComCodigoEmail,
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
    setModo(novoModo);
    setEtapaCodigo(false);
    setCodigo('');
    setCodigoSimulado(null);
  };

  const enviarFormulario = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      if (modo === 'entrar') {
        await entrarComEmail(email, senha);
        return;
      }

      if (!etapaCodigo) {
        if (modo === 'cadastro') {
          if (nome.trim().length < 2 || senha.length < 4) {
            await confirmarCadastroComCodigo({ nome, email, senha, codigo: '' });
            return;
          }
        }
        const res = await solicitarCodigoPorEmail(email);
        if (res.enviado) {
          setEtapaCodigo(true);
          setCodigoSimulado(res.codigoDemo ?? null);
        }
        return;
      }

      if (modo === 'cadastro') {
        await confirmarCadastroComCodigo({ nome, email, senha, codigo });
      } else {
        await entrarComCodigoEmail({ email, codigo });
      }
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

  const clicarGoogle = async () => {
    limparErro();
    if (supabaseConfigurado) {
      setOcupado(true);
      try {
        await entrarComGoogle();
      } finally {
        setOcupado(false);
      }
      return;
    }
    setModalGoogle(true);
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
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.conteudo}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.marca}>
            <View style={[styles.iconeMarca, { backgroundColor: tema.accentSoft }]}>
              <Ionicons name="pulse" size={30} color={tema.accent} />
            </View>
            <ThemedText style={styles.logo}>LifeOs</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centro}>
              Estudos e treinos adaptados ao seu trabalho e à sua energia
            </ThemedText>
          </View>

          <Cartao>
            <View
              style={[
                styles.segmentos,
                { backgroundColor: tema.background, borderColor: tema.border },
              ]}>
              {(
                [
                  { id: 'entrar', rotulo: 'Entrar' },
                  { id: 'cadastro', rotulo: 'Criar conta' },
                  { id: 'codigo', rotulo: 'Por código' },
                ] as const
              ).map((op) => {
                const ativo = modo === op.id;
                return (
                  <Pressable
                    key={op.id}
                    onPress={() => trocarModo(op.id)}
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

            {etapaCodigo ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  Enviamos um código de 6 dígitos para <ThemedText type="smallBold">{email}</ThemedText>.
                </ThemedText>

                {codigoSimulado ? (
                  <View
                    style={[
                      styles.caixaDemoEmail,
                      { backgroundColor: tema.accentSoft, borderColor: tema.accent },
                    ]}>
                    <Ionicons name="mail-open-outline" size={18} color={tema.accent} />
                    <ThemedText type="small" style={styles.flex1}>
                      E-mail simulado: seu código é{' '}
                      <ThemedText type="smallBold" style={{ color: tema.accent }}>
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

                {erro ? (
                  <ThemedText type="small" style={{ color: tema.consistencia }}>
                    {erro}
                  </ThemedText>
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
                      onPress={() => setEtapaCodigo(false)}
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

                {modo !== 'codigo' ? (
                  <TextInput
                    value={senha}
                    onChangeText={setSenha}
                    placeholder="Senha (mín. 4 caracteres)"
                    placeholderTextColor={tema.textSecondary}
                    secureTextEntry
                    onSubmitEditing={() => void enviarFormulario()}
                    style={estiloInput}
                  />
                ) : null}

                {erro ? (
                  <ThemedText type="small" style={{ color: tema.consistencia }}>
                    {erro}
                  </ThemedText>
                ) : null}

                <Botao
                  icone={modo === 'codigo' ? 'mail-outline' : undefined}
                  rotulo={
                    ocupado
                      ? 'Aguarde...'
                      : modo === 'entrar'
                        ? 'Entrar'
                        : 'Enviar código para o e-mail'
                  }
                  desabilitado={ocupado}
                  onPress={() => void enviarFormulario()}
                />
              </>
            )}

            <View style={styles.divisorRow}>
              <View style={[styles.divisorLinha, { backgroundColor: tema.border }]} />
              <ThemedText type="small" themeColor="textSecondary">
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
            onPress={() => void entrarModoDemo()}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal Google Demonstração */}
      <Modal
        visible={modalGoogle}
        transparent
        animationType="fade"
        onRequestClose={() => setModalGoogle(false)}>
        <View style={styles.modalFundo}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tema.backgroundElement, borderColor: tema.border },
            ]}>
            <View style={styles.modalTopo}>
              <Ionicons name="logo-google" size={20} color={tema.text} />
              <ThemedText type="smallBold">Conta Google (Demonstração)</ThemedText>
            </View>

            {contasGoogle.length > 0 ? (
              <View style={{ gap: Spacing.two }}>
                <ThemedText type="small" themeColor="textSecondary">
                  Contas recentes:
                </ThemedText>
                {contasGoogle.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => void confirmarGoogleDemo({ nome: c.nome, email: c.email })}
                    style={[
                      styles.contaItem,
                      { backgroundColor: tema.background, borderColor: tema.border },
                    ]}>
                    <Ionicons name="person-circle-outline" size={22} color={tema.accent} />
                    <View style={styles.flex1}>
                      <ThemedText type="smallBold">{c.nome}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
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
            <Botao
              icone="logo-google"
              rotulo="Entrar com esta conta"
              desabilitado={ocupado}
              onPress={() => void confirmarGoogleDemo()}
            />
            <Botao rotulo="Cancelar" variante="ghost" onPress={() => setModalGoogle(false)} />
          </View>
        </View>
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
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  marca: { alignItems: 'center', gap: Spacing.one, marginBottom: Spacing.one },
  iconeMarca: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  logo: { fontSize: 34, lineHeight: 40, fontWeight: 800, letterSpacing: -0.8 },
  centro: { textAlign: 'center' },
  segmentos: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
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
    padding: Spacing.two,
    borderRadius: 12,
    borderWidth: 1,
  },
  linhaAcoes: { flexDirection: 'row', gap: Spacing.two },
  divisorRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  divisorLinha: { flex: 1, height: 1 },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: Spacing.three,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  modalTopo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  contaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: 12,
    borderWidth: 1,
  },
});
