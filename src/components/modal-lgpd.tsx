import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Botao } from '@/components/cartao';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { SECOES_TERMOS_LGPD, VERSAO_TERMOS_LGPD } from '@/lib/lgpd';

export function ModalLgpd({
  visivel,
  aoFechar,
  aoAceitar,
  rotuloAceitar = 'Concordo e continuar',
}: {
  visivel: boolean;
  aoFechar: () => void;
  aoAceitar?: () => void;
  rotuloAceitar?: string;
}) {
  const tema = useTheme();

  return (
    <Modal visible={visivel} transparent animationType="fade" onRequestClose={aoFechar}>
      <View style={styles.fundo}>
        <View
          style={[
            styles.card,
            { backgroundColor: tema.backgroundElement, borderColor: tema.border },
          ]}>
          <View style={styles.topo}>
            <View style={styles.tituloWrap}>
              <Ionicons name="shield-checkmark-outline" size={20} color={tema.accent} />
              <ThemedText type="smallBold">Termos de Uso e Privacidade (LGPD)</ThemedText>
            </View>
            <Pressable onPress={aoFechar} hitSlop={8}>
              <Ionicons name="close" size={22} color={tema.textSecondary} />
            </Pressable>
          </View>

          <ThemedText type="small" themeColor="textSecondary">
            Versão {VERSAO_TERMOS_LGPD} · Lei nº 13.709/2018
          </ThemedText>

          <ScrollView style={styles.lista} contentContainerStyle={styles.listaConteudo}>
            {SECOES_TERMOS_LGPD.map((sec) => (
              <View key={sec.titulo} style={styles.secao}>
                <ThemedText type="smallBold">{sec.titulo}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {sec.conteudo}
                </ThemedText>
              </View>
            ))}
          </ScrollView>

          <View style={styles.acoes}>
            {aoAceitar ? (
              <Botao icone="checkmark" rotulo={rotuloAceitar} onPress={aoAceitar} />
            ) : null}
            <Botao rotulo="Fechar" variante="ghost" onPress={aoFechar} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: Spacing.three,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
    maxHeight: '82%',
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  tituloWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flex: 1 },
  lista: { maxHeight: 340 },
  listaConteudo: { gap: Spacing.three, paddingVertical: Spacing.one },
  secao: { gap: 4 },
  acoes: { gap: Spacing.one, marginTop: Spacing.one },
});
