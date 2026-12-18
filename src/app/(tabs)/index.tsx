import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Botao, Cartao, EstadoVazio } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dataLocalISO, formatarJanelaTrabalho, resumoModo } from '@/lib/motor';
import { useRotina } from '@/stores/rotina';
import {
  ROTULO_ENERGIA,
  ROTULO_MODO,
  type Bloco,
  type NivelEnergia,
  type TipoBloco,
} from '@/types/dominio';

const ENERGIAS: NivelEnergia[] = ['alta', 'media', 'baixa'];

const ICONE_TIPO: Record<TipoBloco, string> = {
  treino: '💪',
  estudo: '📚',
  entrega: '📌',
  descanso: '🌿',
};

function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export default function HojeScreen() {
  const tema = useTheme();
  const [ritualAberto, setRitualAberto] = useState(false);

  const {
    janelas,
    treinos,
    materias,
    entregas,
    diaAtual,
    expedienteEncerradoData,
    recalcularDiaHoje,
    registrarFimExpediente,
    ativarDiaCaotico,
    ativarDescansoPlanejado,
    concluirBloco,
    desfazerBloco,
    reduzirBloco,
    microPassoBloco,
    moverBloco,
    carregarExemplo,
  } = useRotina();

  const hoje = dataLocalISO();
  const diaSemana = new Date().getDay();
  const janelaHoje = janelas.find((j) => j.dia_semana === diaSemana);
  const energia = diaAtual?.energia ?? null;
  const modo = diaAtual?.modo ?? 'padrao';
  const blocos = diaAtual?.blocos ?? [];
  const jaEncerrouExpediente = expedienteEncerradoData === hoje;

  const corEnergia = {
    alta: tema.energiaAlta,
    media: tema.energiaMedia,
    baixa: tema.energiaBaixa,
  };

  const corModo = {
    padrao: tema.energiaAlta,
    reduzido: tema.energiaMedia,
    sobrevivencia: tema.energiaBaixa,
  };

  const dataHoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const semBase = janelas.length === 0 && treinos.length === 0 && materias.length === 0 && entregas.length === 0;

  return (
    <Tela titulo={saudacao()} subtitulo={dataHoje}>
      {/* Resumo do trabalho + Modo do dia */}
      <Cartao>
        <View style={styles.linhaTopo}>
          <View style={styles.flex1}>
            <ThemedText type="small" themeColor="textSecondary">
              {formatarJanelaTrabalho(janelaHoje)}
            </ThemedText>
            <ThemedText type="smallBold">Modo {ROTULO_MODO[modo]}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {resumoModo(modo)}
            </ThemedText>
          </View>
          <View style={[styles.seloModo, { backgroundColor: corModo[modo] }]}>
            <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
              {ROTULO_MODO[modo]}
            </ThemedText>
          </View>
        </View>

        {janelaHoje && !jaEncerrouExpediente ? (
          <Botao
            rotulo={ritualAberto ? 'Fechar ritual' : '🌇 Saí do trabalho'}
            variante="secundario"
            onPress={() => setRitualAberto((a) => !a)}
          />
        ) : jaEncerrouExpediente ? (
          <ThemedText type="small" themeColor="textSecondary">
            🌇 Expediente encerrado hoje
            {diaAtual?.expediente_fim_real ? ` às ${diaAtual.expediente_fim_real}` : ''} · plano noturno ajustado.
          </ThemedText>
        ) : null}

        {ritualAberto ? (
          <View style={[styles.ritualBox, { backgroundColor: tema.background }]}>
            <ThemedText type="smallBold">Ritual de fim de expediente</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Como você está saindo hoje? O plano da noite se ajusta na hora:
            </ThemedText>
            <View style={styles.linha}>
              {ENERGIAS.map((nivel) => (
                <Pressable
                  key={nivel}
                  onPress={() => {
                    registrarFimExpediente(nivel);
                    setRitualAberto(false);
                  }}
                  style={[styles.chip, { backgroundColor: corEnergia[nivel] }]}>
                  <ThemedText type="small" style={{ color: '#FFFFFF' }}>
                    {ROTULO_ENERGIA[nivel]}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </Cartao>

      {/* Seletor rápido de Energia */}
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
                onPress={() => recalcularDiaHoje({ energia: nivel })}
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

      {/* Lista de blocos do dia */}
      {semBase ? (
        <Cartao>
          <EstadoVazio
            emoji="🗓️"
            titulo="Sua rotina base ainda está vazia"
            texto="Cadastre seu horário de trabalho, treinos e matérias na aba Semana ou carregue um exemplo para testar agora."
          />
          <View style={styles.acoesVazio}>
            <Botao rotulo="Carregar rotina de exemplo" onPress={carregarExemplo} />
            <Botao rotulo="Ir para Minha semana" variante="secundario" onPress={() => router.push('/semana')} />
          </View>
        </Cartao>
      ) : blocos.length === 0 ? (
        <EstadoVazio
          emoji="✨"
          titulo="Nenhum bloco pendente para hoje"
          texto="Adicione um treino para este dia da semana ou matérias na aba Semana."
        />
      ) : (
        blocos.map((bloco) => (
          <CardBloco
            key={bloco.id}
            bloco={bloco}
            onFocar={() => router.push({ pathname: '/foco', params: { blocoId: bloco.id } })}
            onConcluir={() => concluirBloco(bloco.id)}
            onDesfazer={() => desfazerBloco(bloco.id)}
            onReduzir={() => reduzirBloco(bloco.id)}
            onMicro={() => microPassoBloco(bloco.id)}
            onMover={() => moverBloco(bloco.id)}
          />
        ))
      )}

      {/* Ações de emergência / descanso */}
      {!semBase && !diaAtual?.descanso_planejado ? (
        <View style={styles.acoesVazio}>
          {modo !== 'sobrevivencia' ? (
            <Botao
              rotulo="🌪️ Dia caótico (reduzir para 1 micro-passo)"
              variante="secundario"
              onPress={ativarDiaCaotico}
            />
          ) : null}
          <Botao
            rotulo="🌿 Marcar hoje como Descanso Planejado"
            variante="secundario"
            onPress={ativarDescansoPlanejado}
          />
        </View>
      ) : null}
    </Tela>
  );
}

function CardBloco({
  bloco,
  onFocar,
  onConcluir,
  onDesfazer,
  onReduzir,
  onMicro,
  onMover,
}: {
  bloco: Bloco;
  onFocar: () => void;
  onConcluir: () => void;
  onDesfazer: () => void;
  onReduzir: () => void;
  onMicro: () => void;
  onMover: () => void;
}) {
  const tema = useTheme();
  const concluido = bloco.status === 'concluido';
  const movido = bloco.status === 'movido';
  const duracaoExpress = Math.max(10, Math.min(25, Math.round(bloco.duracao_min / 2)));

  return (
    <Cartao style={concluido || movido ? { opacity: 0.65 } : undefined}>
      <View style={styles.linhaTopo}>
        <View style={styles.flex1}>
          <ThemedText type="small" themeColor="textSecondary">
            {ICONE_TIPO[bloco.tipo]} {bloco.inicio ? `${bloco.inicio} · ` : ''}
            {bloco.duracao_min > 0 ? `${bloco.duracao_min} min` : 'Dia livre'}
            {bloco.versao !== 'completa' ? ` · ${bloco.versao}` : ''}
          </ThemedText>
          <ThemedText
            type="default"
            style={[{ fontWeight: 700 }, concluido ? { textDecorationLine: 'line-through' } : undefined]}>
            {bloco.titulo}
          </ThemedText>
          {bloco.nota ? (
            <ThemedText type="small" themeColor="textSecondary">
              Nota: {bloco.nota}
            </ThemedText>
          ) : null}
        </View>
        {concluido ? <ThemedText type="smallBold">✓ Feito</ThemedText> : null}
        {movido ? <ThemedText type="small">Adiado</ThemedText> : null}
        {(concluido || movido) && bloco.tipo !== 'descanso' ? (
          <AcaoRapida rotulo="Desfazer" onPress={onDesfazer} cor={tema.backgroundSelected} />
        ) : null}
      </View>

      {bloco.status === 'pendente' ? (
        <View style={styles.acoesBloco}>
          <Botao rotulo="Iniciar foco" onPress={onFocar} />
          <View style={styles.linhaAcoes}>
            <AcaoRapida rotulo="✓ Concluir" onPress={onConcluir} cor={tema.backgroundSelected} />
            {bloco.versao === 'completa' ? (
              <AcaoRapida
                rotulo={`⚡ Reduzir (${duracaoExpress} min)`}
                onPress={onReduzir}
                cor={tema.backgroundSelected}
              />
            ) : null}
            {bloco.versao !== 'micro' ? (
              <AcaoRapida rotulo="🌱 5 min" onPress={onMicro} cor={tema.backgroundSelected} />
            ) : null}
            <AcaoRapida rotulo="↻ Mover" onPress={onMover} cor={tema.backgroundSelected} />
          </View>
        </View>
      ) : null}
    </Cartao>
  );
}

function AcaoRapida({ rotulo, onPress, cor }: { rotulo: string; onPress: () => void; cor: string }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.acaoRapida, { backgroundColor: cor }, pressed && { opacity: 0.7 }]}>
      <ThemedText type="small">{rotulo}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  linhaTopo: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  flex1: { flex: 1, gap: 2 },
  chip: { borderRadius: Spacing.five, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  seloModo: { borderRadius: Spacing.five, paddingVertical: 4, paddingHorizontal: 10 },
  ritualBox: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  acoesVazio: { gap: Spacing.two },
  acoesBloco: { gap: Spacing.two, marginTop: Spacing.one },
  linhaAcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  acaoRapida: { borderRadius: Spacing.three, paddingVertical: 8, paddingHorizontal: 12 },
});
