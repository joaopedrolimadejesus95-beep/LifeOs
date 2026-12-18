import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Botao, Cartao, EstadoVazio, type NomeIcone } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dataLocalISO, formatarJanelaTrabalho } from '@/lib/motor';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';
import {
  ROTULO_MODO,
  type Bloco,
  type NivelEnergia,
  type TipoBloco,
} from '@/types/dominio';

const OPCOES_ENERGIA: { nivel: NivelEnergia; rotulo: string; icone: NomeIcone }[] = [
  { nivel: 'alta', rotulo: 'Alta', icone: 'flash-outline' },
  { nivel: 'media', rotulo: 'Média', icone: 'partly-sunny-outline' },
  { nivel: 'baixa', rotulo: 'Baixa', icone: 'battery-half-outline' },
];

const ICONE_TIPO: Record<TipoBloco, NomeIcone> = {
  treino: 'barbell-outline',
  estudo: 'book-outline',
  entrega: 'flag-outline',
  descanso: 'leaf-outline',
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
  const usuarioAtual = useAuth((s) => s.usuarioAtual);

  const {
    janelas,
    treinos,
    materias,
    entregas,
    diaAtual,
    expedienteEncerradoData,
    nuvemVerificada,
    onboardingConcluido,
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

  const redirecionouRef = useRef(false);
  const semBase =
    janelas.length === 0 && treinos.length === 0 && materias.length === 0 && entregas.length === 0;

  useEffect(() => {
    if (nuvemVerificada && !onboardingConcluido && semBase && !redirecionouRef.current) {
      redirecionouRef.current = true;
      router.replace('/cadastro-inicial');
    }
  }, [nuvemVerificada, onboardingConcluido, semBase]);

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

  const corTipo: Record<TipoBloco, string> = {
    treino: tema.corpo,
    estudo: tema.foco,
    entrega: tema.consistencia,
    descanso: tema.corpo,
  };

  const dataHoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });

  const primeiroPendenteId = blocos.find((b) => b.status === 'pendente')?.id;

  const primeiroNome = usuarioAtual?.nome ? usuarioAtual.nome.split(' ')[0] : null;
  const tituloHoje =
    primeiroNome && usuarioAtual?.provedor !== 'demo'
      ? `${saudacao()}, ${primeiroNome}`
      : saudacao();

  return (
    <Tela
      titulo={tituloHoje}
      subtitulo={dataHoje}
      acaoDireita={
        <View style={styles.linhaTopo}>
          <View style={[styles.seloModo, { backgroundColor: tema.accentSoft }]}>
            <ThemedText style={[styles.seloModoTexto, { color: tema.accent }]}>
              {ROTULO_MODO[modo]}
            </ThemedText>
          </View>
          <Pressable onPress={() => router.push('/perfil')} hitSlop={6}>
            <AvatarPerfil
              nome={usuarioAtual?.nome}
              emoji={usuarioAtual?.avatarEmoji}
              cor={usuarioAtual?.avatarCor}
              tamanho={34}
            />
          </Pressable>
        </View>
      }>
      {/* Painel compacto de Trabalho + Energia */}
      <Cartao>
        <View style={styles.linhaTopo}>
          <View style={styles.linhaIcone}>
            <Ionicons name="briefcase-outline" size={16} color={tema.textSecondary} />
            <ThemedText type="small" themeColor="textSecondary">
              {formatarJanelaTrabalho(janelaHoje)}
            </ThemedText>
          </View>
          {janelaHoje && !jaEncerrouExpediente ? (
            <Pressable
              onPress={() => setRitualAberto((a) => !a)}
              style={[styles.pillPequena, { backgroundColor: tema.backgroundSelected }]}>
              <ThemedText style={styles.pillTexto}>
                {ritualAberto ? 'Fechar' : 'Saí do trabalho'}
              </ThemedText>
            </Pressable>
          ) : jaEncerrouExpediente ? (
            <ThemedText style={[styles.pillTexto, { color: tema.corpo }]}>
              ✓ Encerrado{diaAtual?.expediente_fim_real ? ` ${diaAtual.expediente_fim_real}` : ''}
            </ThemedText>
          ) : null}
        </View>

        {ritualAberto ? (
          <View style={[styles.ritualBox, { backgroundColor: tema.background }]}>
            <ThemedText type="smallBold">Como está saindo hoje?</ThemedText>
            <View style={styles.linhaSegmento}>
              {OPCOES_ENERGIA.map((op) => (
                <Pressable
                  key={op.nivel}
                  onPress={() => {
                    registrarFimExpediente(op.nivel);
                    setRitualAberto(false);
                  }}
                  style={[styles.segEnergia, { backgroundColor: tema.backgroundSelected }]}>
                  <Ionicons name={op.icone} size={15} color={corEnergia[op.nivel]} />
                  <ThemedText type="small">{op.rotulo}</ThemedText>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.linhaSegmento}>
            {OPCOES_ENERGIA.map((op) => {
              const ativo = energia === op.nivel;
              const cor = corEnergia[op.nivel];
              return (
                <Pressable
                  key={op.nivel}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  onPress={() => recalcularDiaHoje({ energia: op.nivel })}
                  style={[
                    styles.segEnergia,
                    {
                      backgroundColor: ativo ? tema.backgroundSelected : tema.background,
                      borderColor: ativo ? cor : tema.border,
                      borderWidth: 1,
                    },
                  ]}>
                  <Ionicons name={op.icone} size={15} color={ativo ? cor : tema.textSecondary} />
                  <ThemedText
                    type="small"
                    style={{ color: ativo ? tema.text : tema.textSecondary }}>
                    {op.rotulo}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        )}
      </Cartao>

      {/* Blocos do dia */}
      {semBase ? (
        <Cartao>
          <EstadoVazio
            icone="calendar-outline"
            titulo="Monte sua rotina"
            texto="Carregue um exemplo rápido ou configure na aba Semana."
          />
          <View style={styles.linhaAcoesRodape}>
            <View style={styles.flex1}>
              <Botao
                icone="list-outline"
                rotulo="Cadastro guiado"
                onPress={() => router.push('/cadastro-inicial')}
              />
            </View>
            <View style={styles.flex1}>
              <Botao
                icone="sparkles-outline"
                rotulo="Exemplo"
                variante="secundario"
                onPress={carregarExemplo}
              />
            </View>
          </View>
        </Cartao>
      ) : blocos.length === 0 ? (
        <EstadoVazio
          icone="checkmark-done-outline"
          titulo="Tudo livre hoje"
          texto="Sem blocos pendentes para este dia."
        />
      ) : (
        blocos.map((bloco) => (
          <CardBloco
            key={bloco.id}
            bloco={bloco}
            ehProximo={bloco.id === primeiroPendenteId}
            corLateral={corTipo[bloco.tipo]}
            onFocar={() => router.push({ pathname: '/foco', params: { blocoId: bloco.id } })}
            onConcluir={() => concluirBloco(bloco.id)}
            onDesfazer={() => desfazerBloco(bloco.id)}
            onReduzir={() => reduzirBloco(bloco.id)}
            onMicro={() => microPassoBloco(bloco.id)}
            onMover={() => moverBloco(bloco.id)}
          />
        ))
      )}

      {/* Ações rápidas do dia */}
      {!semBase && !diaAtual?.descanso_planejado ? (
        <View style={styles.linhaAcoesRodape}>
          {modo !== 'sobrevivencia' ? (
            <View style={styles.flex1}>
              <Botao
                icone="thunderstorm-outline"
                rotulo="Dia caótico"
                variante="secundario"
                onPress={ativarDiaCaotico}
              />
            </View>
          ) : null}
          <View style={styles.flex1}>
            <Botao
              icone="leaf-outline"
              rotulo="Descanso"
              variante="secundario"
              onPress={ativarDescansoPlanejado}
            />
          </View>
        </View>
      ) : null}
    </Tela>
  );
}

function CardBloco({
  bloco,
  ehProximo,
  corLateral,
  onFocar,
  onConcluir,
  onDesfazer,
  onReduzir,
  onMicro,
  onMover,
}: {
  bloco: Bloco;
  ehProximo: boolean;
  corLateral: string;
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
    <Cartao
      corBordaLateral={corLateral}
      style={
        concluido || movido
          ? { opacity: 0.6 }
          : !ehProximo && bloco.status === 'pendente'
            ? { opacity: 0.88 }
            : undefined
      }>
      <View style={styles.linhaTopo}>
        <View style={styles.flex1}>
          <View style={styles.linhaIcone}>
            <Ionicons name={ICONE_TIPO[bloco.tipo]} size={14} color={corLateral} />
            <ThemedText type="small" themeColor="textSecondary">
              {bloco.inicio ? `${bloco.inicio} · ` : ''}
              {bloco.duracao_min > 0 ? `${bloco.duracao_min} min` : 'Livre'}
              {bloco.versao !== 'completa' ? ` · ${bloco.versao}` : ''}
            </ThemedText>
            {ehProximo ? (
              <View style={[styles.pillAgora, { backgroundColor: tema.accentSoft }]}>
                <ThemedText style={[styles.pillAgoraTexto, { color: tema.accent }]}>
                  AGORA
                </ThemedText>
              </View>
            ) : null}
          </View>
          <ThemedText
            style={[
              styles.tituloBloco,
              concluido ? { textDecorationLine: 'line-through' } : undefined,
            ]}>
            {bloco.titulo}
          </ThemedText>
          {bloco.nota ? (
            <ThemedText type="small" themeColor="textSecondary">
              {bloco.nota}
            </ThemedText>
          ) : null}
        </View>

        {concluido || movido ? (
          <Pressable
            onPress={bloco.tipo !== 'descanso' ? onDesfazer : undefined}
            style={[styles.pillPequena, { backgroundColor: tema.backgroundSelected }]}>
            <ThemedText style={styles.pillTexto}>
              {concluido ? (bloco.tipo === 'descanso' ? '✓ Feito' : 'Desfazer') : 'Desfazer'}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      {bloco.status === 'pendente' ? (
        <View style={styles.acoesBloco}>
          <Botao
            icone="play"
            rotulo={ehProximo ? 'Iniciar foco' : 'Iniciar'}
            variante={ehProximo ? 'primario' : 'secundario'}
            onPress={onFocar}
          />
          {ehProximo ? (
            <View style={styles.linhaAcoes}>
              <AcaoCompacta icone="checkmark" rotulo="Feito" onPress={onConcluir} />
              {bloco.versao === 'completa' ? (
                <AcaoCompacta
                  icone="flash-outline"
                  rotulo={`${duracaoExpress}m`}
                  onPress={onReduzir}
                />
              ) : null}
              {bloco.versao !== 'micro' ? (
                <AcaoCompacta icone="leaf-outline" rotulo="5m" onPress={onMicro} />
              ) : null}
              <AcaoCompacta icone="arrow-redo-outline" rotulo="Adiar" onPress={onMover} />
            </View>
          ) : null}
        </View>
      ) : null}
    </Cartao>
  );
}

function AcaoCompacta({
  icone,
  rotulo,
  onPress,
}: {
  icone: NomeIcone;
  rotulo: string;
  onPress: () => void;
}) {
  const tema = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.acaoCompacta,
        { backgroundColor: tema.backgroundSelected, borderColor: tema.border },
        pressed && { opacity: 0.7 },
      ]}>
      <Ionicons name={icone} size={14} color={tema.textSecondary} />
      <ThemedText style={[styles.acaoTexto, { color: tema.text }]}>{rotulo}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  seloModo: { borderRadius: 20, paddingVertical: 5, paddingHorizontal: 12 },
  seloModoTexto: { fontSize: 12, fontWeight: '700' },
  linhaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  linhaIcone: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex1: { flex: 1, gap: 3 },
  pillPequena: { borderRadius: 20, paddingVertical: 4, paddingHorizontal: 10 },
  pillTexto: { fontSize: 12, fontWeight: '600' },
  pillAgora: { borderRadius: 6, paddingVertical: 2, paddingHorizontal: 7, marginLeft: 4 },
  pillAgoraTexto: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  ritualBox: { borderRadius: 12, padding: Spacing.two, gap: Spacing.two },
  linhaSegmento: { flexDirection: 'row', gap: Spacing.two },
  segEnergia: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
  },
  tituloBloco: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  acoesBloco: { gap: Spacing.two, marginTop: Spacing.one },
  linhaAcoes: { flexDirection: 'row', gap: Spacing.two },
  acaoCompacta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  acaoTexto: { fontSize: 12, fontWeight: '600' },
  linhaAcoesRodape: { flexDirection: 'row', gap: Spacing.two },
});
