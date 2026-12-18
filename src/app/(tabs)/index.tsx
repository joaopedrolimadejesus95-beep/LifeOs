import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Botao, Cartao, EstadoVazio, type NomeIcone } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { dataLocalISO, formatarJanelaTrabalho, horaDeMinutos, minutosDeHora } from '@/lib/motor';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';
import {
  ICONE_ENERGIA,
  ROTULO_MODO,
  type Bloco,
  type NivelEnergia,
  type TipoBloco,
} from '@/types/dominio';

const OPCOES_ENERGIA: { nivel: NivelEnergia; rotulo: string; icone: NomeIcone }[] = [
  { nivel: 'alta', rotulo: 'Alta', icone: ICONE_ENERGIA.alta },
  { nivel: 'media', rotulo: 'Média', icone: ICONE_ENERGIA.media },
  { nivel: 'baixa', rotulo: 'Baixa', icone: ICONE_ENERGIA.baixa },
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

function horarioFimBloco(inicio?: string | null, duracaoMin = 0): string | null {
  if (!inicio || duracaoMin <= 0) return null;
  return horaDeMinutos(minutosDeHora(inicio) + duracaoMin);
}

export default function HojeScreen() {
  const tema = useTheme();
  const [modoSaida, setModoSaida] = useState(false);
  const usuarioAtual = useAuth((s) => s.usuarioAtual);

  const {
    usuarioIdAtivo,
    janelas,
    treinos,
    materias,
    entregas,
    diaAtual,
    expedienteEncerradoData,
    hidratado,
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
  const usuarioEsperado = usuarioAtual?.id ?? 'convidado';
  const semBase =
    janelas.length === 0 && treinos.length === 0 && materias.length === 0 && entregas.length === 0;

  useEffect(() => {
    redirecionouRef.current = false;
  }, [usuarioEsperado]);

  useEffect(() => {
    if (
      hidratado &&
      nuvemVerificada &&
      usuarioIdAtivo === usuarioEsperado &&
      !onboardingConcluido &&
      semBase &&
      !redirecionouRef.current
    ) {
      redirecionouRef.current = true;
      router.replace('/cadastro-inicial');
    }
  }, [hidratado, nuvemVerificada, usuarioIdAtivo, usuarioEsperado, onboardingConcluido, semBase]);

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

  const selecionarEnergia = (nivel: NivelEnergia) => {
    if (modoSaida) {
      registrarFimExpediente(nivel);
      setModoSaida(false);
    } else {
      recalcularDiaHoje({ energia: nivel });
    }
  };

  const confirmarModoEspecial = (tipo: 'caotico' | 'descanso') => {
    const titulo = tipo === 'caotico' ? 'Ativar Dia Caótico?' : 'Marcar descanso hoje?';
    const msg =
      tipo === 'caotico'
        ? 'Isso reduz o restante do dia para apenas 1 micro-passo de até 10 min.'
        : 'Substitui os blocos pendentes de hoje por descanso planejado mantendo sua sequência.';
    const executar = tipo === 'caotico' ? ativarDiaCaotico : ativarDescansoPlanejado;

    if (Platform.OS === 'web') {
      const precisaConfirmar =
        tipo === 'descanso' ? blocos.length > 0 : blocos.some((b) => b.status === 'pendente');
      if (!precisaConfirmar || window.confirm(`${titulo}\n\n${msg}`)) {
        executar();
      }
      return;
    }

    Alert.alert(titulo, msg, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', onPress: executar },
    ]);
  };

  return (
    <Tela
      titulo={tituloHoje}
      subtitulo={dataHoje}
      acaoDireita={
        <View style={styles.headerDireita}>
          <View style={[styles.seloModo, { backgroundColor: tema.accentSoft }]}>
            <ThemedText style={[styles.seloModoTexto, { color: tema.accentText }]} numberOfLines={1}>
              {ROTULO_MODO[modo]}
            </ThemedText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir meu perfil"
            onPress={() => router.push('/perfil')}
            hitSlop={6}
            style={styles.btnAvatar}>
            <AvatarPerfil
              nome={usuarioAtual?.nome}
              foto={usuarioAtual?.avatarFoto}
              emoji={usuarioAtual?.avatarEmoji}
              cor={usuarioAtual?.avatarCor}
              tamanho={34}
            />
          </Pressable>
        </View>
      }>
      {/* Contexto compacto do dia (Trabalho + Energia) */}
      <View
        style={[
          styles.faixaContexto,
          { backgroundColor: tema.backgroundElement, borderColor: tema.border },
        ]}>
        <View style={styles.linhaTrabalho}>
          <View style={styles.trabalhoTextoWrap}>
            <Ionicons name="briefcase-outline" size={15} color={tema.textSecondary} />
            <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1} style={styles.flex1}>
              {formatarJanelaTrabalho(janelaHoje)}
            </ThemedText>
          </View>

          {janelaHoje && !jaEncerrouExpediente ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={modoSaida ? 'Cancelar saída' : 'Registrar saída do trabalho'}
              onPress={() => setModoSaida((v) => !v)}
              hitSlop={6}
              style={[
                styles.acaoInline,
                {
                  backgroundColor: modoSaida ? tema.accentSoft : tema.backgroundSelected,
                },
              ]}>
              <ThemedText
                type="caption"
                style={{
                  color: modoSaida ? tema.accentText : tema.text,
                  fontWeight: '600',
                }}>
                {modoSaida ? 'Cancelar' : 'Saí agora'}
              </ThemedText>
            </Pressable>
          ) : jaEncerrouExpediente ? (
            <View style={styles.statusEncerrado}>
              <Ionicons name="checkmark-circle-outline" size={15} color={tema.corpo} />
              <ThemedText type="caption" style={{ color: tema.corpo, fontWeight: '600' }}>
                {diaAtual?.expediente_fim_real ?? 'Encerrado'}
              </ThemedText>
            </View>
          ) : null}
        </View>

        {modoSaida ? (
          <ThemedText type="caption" style={{ color: tema.accentText }}>
            Como está saindo hoje? Escolha sua energia para recalcular:
          </ThemedText>
        ) : null}

        <View style={styles.linhaSegmento}>
          {OPCOES_ENERGIA.map((op) => {
            const ativo = !modoSaida && energia === op.nivel;
            const cor = corEnergia[op.nivel];
            return (
              <Pressable
                key={op.nivel}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
                onPress={() => selecionarEnergia(op.nivel)}
                style={[
                  styles.segEnergia,
                  {
                    backgroundColor: ativo ? tema.backgroundSelected : tema.background,
                    borderColor: ativo ? cor : tema.border,
                  },
                ]}>
                <Ionicons name={op.icone} size={15} color={ativo ? cor : tema.textSecondary} />
                <ThemedText
                  type="caption"
                  numberOfLines={1}
                  style={{
                    color: ativo ? tema.text : tema.textSecondary,
                    fontWeight: ativo ? '600' : '500',
                  }}>
                  {op.rotulo}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Linha do tempo do dia */}
      {!hidratado ? (
        <View style={styles.carregandoBox}>
          <ActivityIndicator color={tema.accentText} />
          <ThemedText type="caption" themeColor="textSecondary">
            Carregando sua rotina...
          </ThemedText>
        </View>
      ) : semBase ? (
        <Cartao>
          <EstadoVazio
            icone="calendar-outline"
            titulo="Monte sua rotina"
            texto="Configure seus horários e metas em menos de 1 minuto ou teste um exemplo."
          />
          <View style={styles.linhaAcoesRodape}>
            <View style={styles.flex1}>
              <Botao
                icone="list-outline"
                rotulo="Cadastrar"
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
          emCartao
          icone="checkmark-done-outline"
          titulo="Tudo livre hoje"
          texto="Sem blocos pendentes para este dia."
        />
      ) : (
        <View style={styles.timelineWrap}>
          {blocos.map((bloco, index) => (
            <ItemTimeline
              key={bloco.id}
              bloco={bloco}
              ehPrimeiro={index === 0}
              ehUltimo={index === blocos.length - 1}
              ehProximo={bloco.id === primeiroPendenteId}
              corCategoria={corTipo[bloco.tipo]}
              onFocar={() => router.push({ pathname: '/foco', params: { blocoId: bloco.id } })}
              onConcluir={() => concluirBloco(bloco.id)}
              onDesfazer={() => desfazerBloco(bloco.id)}
              onReduzir={() => reduzirBloco(bloco.id)}
              onMicro={() => microPassoBloco(bloco.id)}
              onMover={() => moverBloco(bloco.id)}
            />
          ))}
        </View>
      )}

      {/* Ações rápidas discretas */}
      {hidratado && !semBase && !diaAtual?.descanso_planejado ? (
        <View style={styles.linhaAcoesRodape}>
          {modo !== 'sobrevivencia' ? (
            <View style={styles.flex1}>
              <Botao
                icone="thunderstorm-outline"
                rotulo="Dia caótico"
                variante="ghost"
                onPress={() => confirmarModoEspecial('caotico')}
              />
            </View>
          ) : null}
          <View style={styles.flex1}>
            <Botao
              icone="leaf-outline"
              rotulo="Descanso"
              variante="ghost"
              onPress={() => confirmarModoEspecial('descanso')}
            />
          </View>
        </View>
      ) : null}
    </Tela>
  );
}

function ItemTimeline({
  bloco,
  ehPrimeiro,
  ehUltimo,
  ehProximo,
  corCategoria,
  onFocar,
  onConcluir,
  onDesfazer,
  onReduzir,
  onMicro,
  onMover,
}: {
  bloco: Bloco;
  ehPrimeiro: boolean;
  ehUltimo: boolean;
  ehProximo: boolean;
  corCategoria: string;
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
  const horaFim = horarioFimBloco(bloco.inicio, bloco.duracao_min);

  return (
    <View style={styles.timelineRow}>
      {/* Coluna de horário (Structured) */}
      <View style={styles.colunaHora}>
        <ThemedText type="monoTime" style={{ color: ehProximo ? tema.text : tema.textSecondary }}>
          {bloco.inicio ?? '--:--'}
        </ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {bloco.duracao_min > 0 ? `${bloco.duracao_min}m` : 'livre'}
        </ThemedText>
      </View>

      {/* Eixo conector vertical */}
      <View style={styles.colunaEixo}>
        <View
          style={[
            styles.linhaVert,
            { backgroundColor: ehPrimeiro ? 'transparent' : tema.border },
          ]}
        />
        <View
          style={[
            styles.noIcone,
            {
              backgroundColor: concluido ? tema.backgroundSelected : `${corCategoria}22`,
              borderColor: concluido ? tema.border : corCategoria,
            },
          ]}>
          <Ionicons
            name={concluido ? 'checkmark' : ICONE_TIPO[bloco.tipo]}
            size={15}
            color={concluido ? tema.corpo : corCategoria}
          />
        </View>
        <View
          style={[
            styles.linhaVertFlex,
            { backgroundColor: ehUltimo ? 'transparent' : tema.border },
          ]}
        />
      </View>

      {/* Conteúdo do bloco */}
      <View
        style={[
          styles.conteudoBloco,
          ehProximo && {
            backgroundColor: tema.backgroundElement,
            borderColor: tema.borderFocus,
            borderWidth: 1,
          },
          !ehProximo && {
            borderBottomWidth: ehUltimo ? 0 : 1,
            borderBottomColor: tema.border,
          },
          movido && { opacity: 0.5 },
        ]}>
        <View style={styles.blocoTopo}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Abrir foco: ${bloco.titulo}`}
            disabled={concluido || movido}
            onPress={!concluido && !movido ? onFocar : undefined}
            style={styles.flex1}>
            <View style={styles.metaLinha}>
              {ehProximo ? (
                <ThemedText type="sectionLabel" style={{ color: tema.accentText }}>
                  Agora
                </ThemedText>
              ) : null}
              <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                {bloco.inicio && horaFim ? `${bloco.inicio}–${horaFim}` : 'Sem horário'}
                {bloco.versao !== 'completa' ? ` · ${bloco.versao}` : ''}
                {movido ? ' · adiado' : ''}
              </ThemedText>
            </View>
            <ThemedText
              type="bodyBold"
              style={
                concluido
                  ? { textDecorationLine: 'line-through', color: tema.textSecondary }
                  : undefined
              }>
              {bloco.titulo}
            </ThemedText>
            {bloco.nota ? (
              <ThemedText type="caption" themeColor="textSecondary" numberOfLines={2}>
                {bloco.nota}
              </ThemedText>
            ) : null}
          </Pressable>

          {/* Checkbox tátil estilo Things 3 */}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={concluido ? `Desfazer ${bloco.titulo}` : `Concluir ${bloco.titulo}`}
            accessibilityState={{ checked: concluido }}
            onPress={concluido ? onDesfazer : onConcluir}
            style={styles.btnCheck}>
            <Ionicons
              name={concluido ? 'checkmark-circle' : 'ellipse-outline'}
              size={24}
              color={concluido ? tema.corpo : tema.textSecondary}
            />
          </Pressable>
        </View>

        {ehProximo && !concluido && !movido ? (
          <View style={styles.acoesBloco}>
            <Botao icone="play" rotulo="Iniciar foco" onPress={onFocar} />
            <View style={styles.linhaAcoes}>
              {bloco.versao === 'completa' ? (
                <AcaoCompacta
                  icone="contract-outline"
                  rotulo={`${duracaoExpress}m`}
                  onPress={onReduzir}
                />
              ) : null}
              {bloco.versao !== 'micro' ? (
                <AcaoCompacta icone="footsteps-outline" rotulo="5 min" onPress={onMicro} />
              ) : null}
              <AcaoCompacta icone="arrow-forward-outline" rotulo="Adiar" onPress={onMover} />
            </View>
          </View>
        ) : null}
      </View>
    </View>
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
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={onPress}
      style={({ pressed }) => [
        styles.acaoCompacta,
        { backgroundColor: tema.backgroundSelected, borderColor: tema.border },
        pressed && { opacity: 0.7 },
      ]}>
      <Ionicons name={icone} size={14} color={tema.textSecondary} />
      <ThemedText type="caption" numberOfLines={1} style={{ color: tema.text, fontWeight: '600' }}>
        {rotulo}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerDireita: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  seloModo: {
    borderRadius: Radius.pill,
    paddingVertical: 5,
    paddingHorizontal: 11,
  },
  seloModoTexto: { fontSize: 12, fontWeight: '600' },
  btnAvatar: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faixaContexto: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.two,
  },
  linhaTrabalho: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  trabalhoTextoWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  acaoInline: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    justifyContent: 'center',
  },
  statusEncerrado: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linhaSegmento: { flexDirection: 'row', gap: Spacing.two },
  segEnergia: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  carregandoBox: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.five,
  },
  timelineWrap: { gap: 0 },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.two,
  },
  colunaHora: {
    width: 48,
    paddingTop: 14,
    alignItems: 'flex-end',
    gap: 1,
  },
  colunaEixo: {
    width: 34,
    alignItems: 'center',
  },
  linhaVert: {
    width: 1.5,
    height: 12,
  },
  linhaVertFlex: {
    width: 1.5,
    flex: 1,
    minHeight: 14,
  },
  noIcone: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conteudoBloco: {
    flex: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.two,
    gap: Spacing.md,
  },
  blocoTopo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  metaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  btnCheck: {
    width: 44,
    height: 44,
    marginTop: -6,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acoesBloco: { gap: Spacing.two },
  linhaAcoes: { flexDirection: 'row', gap: Spacing.two },
  acaoCompacta: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  linhaAcoesRodape: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
});
