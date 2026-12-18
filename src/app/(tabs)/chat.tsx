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

type Mensagem = {
  id: string;
  autor: 'usuario' | 'assistente';
  texto: string;
  acoes?: AcaoChat[];
  statusAcoes?: 'pendente' | 'confirmado' | 'descartado';
};

const SUGESTOES = [
  'Trabalho das 8h às 17h, levo 40 min de volta, terça e quinta são pesados',
  'Quero treinar musculação 4x na semana e estudar Cálculo II',
  'Hoje saio às 19h30 e tô morto',
];

export default function ChatScreen() {
  const tema = useTheme();
  const [entrada, setEntrada] = useState('');
  const [enviando, setEnviando] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    {
      id: 'boas_vindas',
      autor: 'assistente',
      texto:
        'Oi! Me conte sua rotina ideal ou o que mudou hoje. Antes de salvar qualquer coisa, eu sempre te mostro um resumo para você confirmar.',
    },
  ]);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [mensagens.length]);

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

  return (
    <SafeAreaView style={[styles.raiz, { backgroundColor: tema.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.cabecalho}>
          <ThemedText style={styles.titulo}>Conversar</ThemedText>
          <ThemedText themeColor="textSecondary">
            Cadastre ou replaneje sua rotina falando naturalmente
          </ThemedText>
        </View>

        <ScrollView ref={scrollRef} contentContainerStyle={styles.lista}>
          {mensagens.length === 1 ? (
            <View style={styles.sugestoesBox}>
              <ThemedText type="small" themeColor="textSecondary">
                Toque para testar um exemplo:
              </ThemedText>
              {SUGESTOES.map((sug) => (
                <Pressable
                  key={sug}
                  onPress={() => void enviar(sug)}
                  style={[styles.sugestao, { backgroundColor: tema.backgroundElement }]}>
                  <ThemedText type="small">“{sug}”</ThemedText>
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
                    },
                  ]}>
                  <ThemedText style={ehUsuario ? { color: '#FFFFFF' } : undefined}>
                    {msg.texto}
                  </ThemedText>
                </View>

                {msg.acoes && msg.acoes.length > 0 ? (
                  <Cartao style={styles.cardPreview}>
                    {msg.acoes.map((a, idx) => (
                      <ThemedText key={idx} type="small">
                        • {a.resumo}
                      </ThemedText>
                    ))}

                    {msg.statusAcoes === 'pendente' ? (
                      <View style={styles.linhaConfirmacao}>
                        <View style={styles.flex1}>
                          <Botao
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
                      <ThemedText type="smallBold" themeColor="textSecondary">
                        {msg.statusAcoes === 'confirmado'
                          ? '✓ Aplicado na sua rotina'
                          : 'Descartado'}
                      </ThemedText>
                    )}
                  </Cartao>
                ) : null}
              </View>
            );
          })}
        </ScrollView>

        <View
          style={[
            styles.barraEntrada,
            {
              backgroundColor: tema.backgroundElement,
              borderTopColor: tema.backgroundSelected,
            },
          ]}>
          <TextInput
            value={entrada}
            onChangeText={setEntrada}
            placeholder="Ex.: Hoje saio às 19h30 e tô cansado..."
            placeholderTextColor={tema.textSecondary}
            onSubmitEditing={() => void enviar()}
            returnKeyType="send"
            style={[
              styles.input,
              { backgroundColor: tema.background, color: tema.text },
            ]}
          />
          <Pressable
            onPress={() => void enviar()}
            disabled={enviando}
            style={[styles.btnEnviar, { backgroundColor: tema.accent, opacity: enviando ? 0.6 : 1 }]}>
            <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
              Enviar
            </ThemedText>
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  titulo: { fontSize: 30, lineHeight: 36, fontWeight: 700 },
  lista: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  sugestoesBox: { gap: Spacing.two },
  sugestao: { padding: Spacing.three, borderRadius: Spacing.three },
  bolhaWrap: { gap: Spacing.two },
  direita: { alignItems: 'flex-end' },
  esquerda: { alignItems: 'flex-start' },
  bolha: {
    maxWidth: '88%',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.four,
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
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  btnEnviar: {
    borderRadius: Spacing.four,
    paddingVertical: 10,
    paddingHorizontal: Spacing.three,
  },
});
