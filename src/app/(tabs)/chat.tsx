import { Ionicons } from '@expo/vector-icons';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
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
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  aplicarAcoesChat,
  enviarParaAssistente,
  type AcaoChat,
} from '@/lib/interpretadorChat';
import { useRotina } from '@/stores/rotina';

type Mensagem = {
  id: string;
  autor: 'usuario' | 'assistente';
  texto: string;
  acoes?: AcaoChat[];
  statusAcoes?: 'pendente' | 'confirmado' | 'descartado';
};

const MENSAGEM_INICIAL: Mensagem = {
  id: 'boas_vindas',
  autor: 'assistente',
  texto: 'Diga sua rotina ou o que mudou hoje. Sempre mostro um resumo antes de salvar.',
};

const SUGESTOES_INICIAIS = [
  'Trabalho das 8h às 17h, levo 40 min de volta',
  'Quero treinar musculação 4x e estudar Cálculo II e Redes',
  'Hoje saio às 19h30 e tô morto',
];

const ATALHOS_DIA = ['O que tenho hoje?', 'Hoje saio às 19h30 e tô morto', 'Dia caótico'];

export default function ChatScreen() {
  const tema = useTheme();
  const [entrada, setEntrada] = useState('');
  const [enviando, setEnviando] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [mensagens, setMensagens] = useState<Mensagem[]>([MENSAGEM_INICIAL]);

  const temRotina = useRotina(
    (s) => s.janelas.length > 0 || s.treinos.length > 0 || s.materias.length > 0
  );

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [mensagens.length, enviando]);

  const enviar = async (textoOpcional?: string) => {
    const texto = (textoOpcional ?? entrada).trim();
    if (!texto || enviando) return;

    const idUser = `u_${Date.now()}`;
    setMensagens((prev) => [...prev, { id: idUser, autor: 'usuario', texto }]);
    if (!textoOpcional) setEntrada('');
    setEnviando(true);

    try {
      const resp = await enviarParaAssistente(texto);
      setMensagens((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          autor: 'assistente',
          texto: resp.respostaTexto,
          acoes: resp.acoes,
          statusAcoes: resp.acoes.length > 0 ? 'pendente' : undefined,
        },
      ]);
    } finally {
      setEnviando(false);
    }
  };

  const confirmarAcoes = (msgId: string, acoes: AcaoChat[]) => {
    aplicarAcoesChat(acoes);
    setMensagens((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, statusAcoes: 'confirmado' } : m))
    );
  };

  const descartarAcoes = (msgId: string) => {
    setMensagens((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, statusAcoes: 'descartado' } : m))
    );
  };

  const atalhos = temRotina ? ATALHOS_DIA : SUGESTOES_INICIAIS;

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.cabecalho}>
          <View style={styles.linhaCabecalho}>
            <ThemedText style={styles.titulo}>Conversar</ThemedText>
            {mensagens.length > 1 ? (
              <Pressable onPress={() => setMensagens([MENSAGEM_INICIAL])} hitSlop={8}>
                <Ionicons name="refresh-outline" size={20} color={tema.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.lista}
          showsVerticalScrollIndicator={false}>
          {mensagens.length === 1 ? (
            <View style={styles.sugestoesBox}>
              {atalhos.map((sug) => (
                <Pressable
                  key={sug}
                  onPress={() => void enviar(sug)}
                  style={[
                    styles.sugestao,
                    { backgroundColor: tema.backgroundElement, borderColor: tema.border },
                  ]}>
                  <Ionicons name="sparkles-outline" size={14} color={tema.accent} />
                  <ThemedText type="small" style={styles.flex1}>
                    {sug}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          ) : null}

          {mensagens.map((msg) => {
            const ehUsuario = msg.autor === 'usuario';
            return (
              <View
                key={msg.id}
                style={[styles.bolhaWrap, ehUsuario ? styles.direita : styles.esquerda]}>
                <View
                  style={[
                    styles.bolha,
                    {
                      backgroundColor: ehUsuario ? tema.accent : tema.backgroundElement,
                      borderColor: ehUsuario ? tema.accent : tema.border,
                    },
                  ]}>
                  <ThemedText style={ehUsuario ? { color: '#FFFFFF' } : undefined}>
                    {msg.texto}
                  </ThemedText>
                </View>

                {msg.acoes && msg.acoes.length > 0 ? (
                  <Cartao style={styles.cardPreview} corBordaLateral={tema.accent}>
                    {msg.acoes.map((a, idx) => (
                      <ThemedText key={idx} type="small">
                        • {a.resumo}
                      </ThemedText>
                    ))}

                    {msg.statusAcoes === 'pendente' ? (
                      <View style={styles.linhaConfirmacao}>
                        <View style={styles.flex1}>
                          <Botao
                            icone="checkmark"
                            rotulo="Confirmar"
                            onPress={() => confirmarAcoes(msg.id, msg.acoes!)}
                          />
                        </View>
                        <View style={styles.flex1}>
                          <Botao
                            rotulo="Descartar"
                            variante="secundario"
                            onPress={() => descartarAcoes(msg.id)}
                          />
                        </View>
                      </View>
                    ) : (
                      <ThemedText
                        type="smallBold"
                        style={{
                          color: msg.statusAcoes === 'confirmado' ? tema.corpo : tema.textSecondary,
                        }}>
                        {msg.statusAcoes === 'confirmado' ? '✓ Aplicado' : 'Descartado'}
                      </ThemedText>
                    )}
                  </Cartao>
                ) : null}
              </View>
            );
          })}

          {enviando ? (
            <View style={[styles.bolhaWrap, styles.esquerda]}>
              <View
                style={[
                  styles.bolha,
                  { backgroundColor: tema.backgroundElement, borderColor: tema.border },
                ]}>
                <ThemedText themeColor="textSecondary">Pensando...</ThemedText>
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.barraEntrada,
            {
              backgroundColor: tema.backgroundElement,
              borderTopColor: tema.border,
            },
          ]}>
          <TextInput
            value={entrada}
            onChangeText={setEntrada}
            placeholder="Ex.: Hoje saio às 19h30 e tô morto..."
            placeholderTextColor={tema.textSecondary}
            onSubmitEditing={() => void enviar()}
            returnKeyType="send"
            style={[
              styles.input,
              { backgroundColor: tema.background, color: tema.text, borderColor: tema.border },
            ]}
          />
          <Pressable
            onPress={() => void enviar()}
            disabled={enviando}
            style={[styles.btnEnviar, { backgroundColor: tema.accent, opacity: enviando ? 0.6 : 1 }]}>
            <Ionicons name="arrow-up" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  raiz: { flex: 1 },
  flex1: { flex: 1 },
  cabecalho: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  linhaCabecalho: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titulo: { fontSize: 28, lineHeight: 34, fontWeight: 700, letterSpacing: -0.4 },
  lista: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  sugestoesBox: { gap: Spacing.two },
  sugestao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 14,
    borderWidth: 1,
  },
  bolhaWrap: { gap: Spacing.two },
  direita: { alignItems: 'flex-end' },
  esquerda: { alignItems: 'flex-start' },
  bolha: {
    maxWidth: '86%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  cardPreview: { width: '100%' },
  linhaConfirmacao: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  barraEntrada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: BottomTabInset + Spacing.two,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  btnEnviar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
