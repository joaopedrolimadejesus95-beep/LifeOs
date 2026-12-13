import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Botao, Cartao, EstadoVazio } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ROTULO_ENERGIA, type NivelEnergia } from '@/types/dominio';

const ENERGIAS: NivelEnergia[] = ['alta', 'media', 'baixa'];

function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function HojeScreen() {
  const tema = useTheme();
  const [energia, setEnergia] = useState<NivelEnergia | null>(null);
  const corEnergia = { alta: tema.energiaAlta, media: tema.energiaMedia, baixa: tema.energiaBaixa };

  const dataHoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <Tela titulo={saudacao()} subtitulo={dataHoje}>
      <Cartao>
        <ThemedText type="smallBold">Como está sua energia agora?</ThemedText>
        <View style={styles.linha}>
          {ENERGIAS.map((nivel) => {
            const ativo = energia === nivel;
            return (
              <Pressable
                key={nivel}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
                onPress={() => setEnergia(nivel)}
                style={[
                  styles.chip,
                  { backgroundColor: ativo ? corEnergia[nivel] : tema.backgroundSelected },
                ]}>
                <ThemedText type="small" style={ativo ? { color: '#FFFFFF' } : undefined}>
                  {ROTULO_ENERGIA[nivel]}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </Cartao>

      <EstadoVazio
        emoji="🗓️"
        titulo="Seu dia ainda está em branco"
        texto="Na Fase 1, aqui vão aparecer até 3 blocos de treino e estudo ajustados ao seu trabalho e à sua energia."
      />

      <Botao rotulo="Abrir tela de Foco (prévia)" variante="secundario" onPress={() => router.push('/foco')} />
    </Tela>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  chip: { borderRadius: Spacing.five, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
});
