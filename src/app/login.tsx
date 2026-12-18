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

export default function LoginScreen() {
  const tema = useTheme();
  const {
    contasSalvas,
    erro,
    limparErro,
    cadastrarComEmail,
    entrarComEmail,
    entrarComGoogle,
    entrarModoDemo,
  } = useAuth();

  const [modo, setModo] = useState<'entrar' | 'cadastro'>('entrar');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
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

  const enviarFormulario = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      if (modo === 'cadastro') {
        await cadastrarComEmail(nome, email, senha);
      } else {
        await entrarComEmail(email, senha);
      }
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
              {(['entrar', 'cadastro'] as const).map((op) => {
                const ativo = modo === op;
                return (
                  <Pressable
                    key={op}
                    onPress={() => {
                      limparErro();
                      setModo(op);
                    }}
                    style={[styles.segItem, ativo && { backgroundColor: tema.accentSoft }]}>
                    <ThemedText
                      style={{
                        fontSize: 13,
                        color: ativo ? tema.text : tema.textSecondary,
                        fontWeight: ativo ? '600' : '500',
                      }}>
                      {op === 'entrar' ? 'Entrar' : 'Criar conta'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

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
              placeholder="Senha (mín. 4 caracteres)"
              placeholderTextColor={tema.textSecondary}
              secureTextEntry
              onSubmitEditing={() => void enviarFormulario()}
              style={estiloInput}
            />

            {erro ? (
              <ThemedText type="small" style={{ color: tema.consistencia }}>
                {erro}
              </ThemedText>
            ) : null}

            <Botao
              rotulo={
                ocupado
                  ? 'Aguarde...'
                  : modo === 'cadastro'
                    ? 'Criar conta'
                    : 'Entrar'
              }
              desabilitado={ocupado}
              onPress={() => void enviarFormulario()}
            />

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
            <Botao
              rotulo="Cancelar"
              variante="ghost"
              onPress={() => setModalGoogle(false)}
            />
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
