import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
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

import { AvatarPerfil } from '@/components/avatar-perfil';
import {
  Botao,
  Cartao,
  EstadoVazio,
  GrupoLista,
  SegmentedControl,
  StatusBanner,
} from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { agendarRitualFimExpediente } from '@/lib/notificacoes';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

type AbaSemana = 'trabalho' | 'treinos' | 'estudos' | 'entregas';

const ABAS: readonly { id: AbaSemana; rotulo: string }[] = [
  { id: 'trabalho', rotulo: 'Trabalho' },
  { id: 'treinos', rotulo: 'Treinos' },
  { id: 'estudos', rotulo: 'Estudos' },
  { id: 'entregas', rotulo: 'Entregas' },
];

const DIAS_SEMANA = [
  { dia: 0, curto: 'D', rotulo: 'Domingo' },
  { dia: 1, curto: 'S', rotulo: 'Segunda' },
  { dia: 2, curto: 'T', rotulo: 'Terça' },
  { dia: 3, curto: 'Q', rotulo: 'Quarta' },
  { dia: 4, curto: 'Q', rotulo: 'Quinta' },
  { dia: 5, curto: 'S', rotulo: 'Sexta' },
  { dia: 6, curto: 'S', rotulo: 'Sábado' },
];

const DIAS_UTEIS = [
  { dia: 1, rotulo: 'Seg' },
  { dia: 2, rotulo: 'Ter' },
  { dia: 3, rotulo: 'Qua' },
  { dia: 4, rotulo: 'Qui' },
  { dia: 5, rotulo: 'Sex' },
];

function validarHoraHHMM(valor: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(valor.trim());
}

export default function SemanaScreen() {
  const tema = useTheme();
  const usuarioAtual = useAuth((s) => s.usuarioAtual);
  const [aba, setAba] = useState<AbaSemana>('trabalho');
  const [modalAberto, setModalAberto] = useState<AbaSemana | null>(null);
  const [erroModal, setErroModal] = useState<string | null>(null);

  const {
    janelas,
    treinos,
    materias,
    entregas,
    aplicarHorarioPadraoSemana,
    adicionarTreino,
    atualizarTreino,
    removerTreino,
    adicionarMateria,
    atualizarMateria,
    removerMateria,
    adicionarEntrega,
    alternarEntregaConcluida,
    removerEntrega,
    carregarExemplo,
  } = useRotina();

  const janelaBase = janelas[0];
  const [inicioTrab, setInicioTrab] = useState(janelaBase?.inicio ?? '09:00');
  const [fimTrab, setFimTrab] = useState(janelaBase?.fim ?? '18:00');
  const [deslocamento, setDeslocamento] = useState(String(janelaBase?.deslocamento_min ?? 30));
  const [diasPesados, setDiasPesados] = useState<number[]>(
    janelas.filter((j) => j.dia_pesado).map((j) => j.dia_semana)
  );

  // Treino modal state
  const [editandoTreinoId, setEditandoTreinoId] = useState<string | null>(null);
  const [nomeTreino, setNomeTreino] = useState('');
  const [durCompleta, setDurCompleta] = useState('50');
  const [durExpress, setDurExpress] = useState('20');
  const [diasTreino, setDiasTreino] = useState<number[]>([1, 3, 5]);

  // Matéria modal state
  const [editandoMateriaId, setEditandoMateriaId] = useState<string | null>(null);
  const [nomeMateria, setNomeMateria] = useState('');
  const [prioridade, setPrioridade] = useState<1 | 2 | 3>(2);

  // Entrega modal state
  const [tituloEntrega, setTituloEntrega] = useState('');
  const [diasPrazo, setDiasPrazo] = useState('1');

  const estiloInput = [
    styles.input,
    { backgroundColor: tema.background, color: tema.text, borderColor: tema.border },
  ];

  const alternarDia = (lista: number[], setLista: (v: number[]) => void, dia: number) => {
    setLista(lista.includes(dia) ? lista.filter((d) => d !== dia) : [...lista, dia]);
  };

  const abrirModalTrabalho = () => {
    setErroModal(null);
    setInicioTrab(janelaBase?.inicio ?? '09:00');
    setFimTrab(janelaBase?.fim ?? '18:00');
    setDeslocamento(String(janelaBase?.deslocamento_min ?? 30));
    setDiasPesados(janelas.filter((j) => j.dia_pesado).map((j) => j.dia_semana));
    setModalAberto('trabalho');
  };

  const salvarTrabalho = async () => {
    const inicio = inicioTrab.trim();
    const fim = fimTrab.trim();
    if (!validarHoraHHMM(inicio) || !validarHoraHHMM(fim)) {
      setErroModal('Use o formato HH:MM para início e fim (ex.: 08:30 e 17:30).');
      return;
    }
    const desl = Math.max(0, Number(deslocamento) || 0);
    aplicarHorarioPadraoSemana(inicio, fim, desl, diasPesados);
    await agendarRitualFimExpediente(fim);
    setModalAberto(null);
  };

  const abrirModalTreino = (t?: (typeof treinos)[number]) => {
    setErroModal(null);
    if (t) {
      setEditandoTreinoId(t.id);
      setNomeTreino(t.nome);
      setDurCompleta(String(t.duracao_completa));
      setDurExpress(String(t.duracao_express));
      setDiasTreino(t.dias_semana);
    } else {
      setEditandoTreinoId(null);
      setNomeTreino('');
      setDurCompleta('50');
      setDurExpress('20');
      setDiasTreino([1, 3, 5]);
    }
    setModalAberto('treinos');
  };

  const salvarTreino = () => {
    const nome = nomeTreino.trim();
    if (!nome) {
      setErroModal('Informe o nome do treino.');
      return;
    }
    const comp = Number(durCompleta.trim());
    const exp = Number(durExpress.trim());
    if (!Number.isInteger(comp) || comp < 10 || comp > 240) {
      setErroModal('Duração completa inválida (informe minutos inteiros entre 10 e 240).');
      return;
    }
    if (!Number.isInteger(exp) || exp < 5 || exp > comp) {
      setErroModal('Duração express inválida (entre 5 min e a duração completa).');
      return;
    }
    if (diasTreino.length === 0) {
      setErroModal('Selecione pelo menos um dia da semana para este treino.');
      return;
    }
    const dados = {
      nome,
      duracao_completa: comp,
      duracao_express: exp,
      dias_semana: diasTreino,
    };
    if (editandoTreinoId) atualizarTreino(editandoTreinoId, dados);
    else adicionarTreino(dados);
    setModalAberto(null);
  };

  const abrirModalMateria = (m?: (typeof materias)[number]) => {
    setErroModal(null);
    if (m) {
      setEditandoMateriaId(m.id);
      setNomeMateria(m.nome);
      setPrioridade(m.prioridade);
    } else {
      setEditandoMateriaId(null);
      setNomeMateria('');
      setPrioridade(2);
    }
    setModalAberto('estudos');
  };

  const salvarMateria = () => {
    const nome = nomeMateria.trim();
    if (!nome) {
      setErroModal('Informe o nome da matéria.');
      return;
    }
    if (editandoMateriaId) atualizarMateria(editandoMateriaId, { nome, prioridade });
    else adicionarMateria({ nome, prioridade });
    setModalAberto(null);
  };

  const salvarEntrega = () => {
    const titulo = tituloEntrega.trim();
    if (!titulo) {
      setErroModal('Informe o título da prova ou entrega.');
      return;
    }
    const dias = Number(diasPrazo.trim() || '0');
    if (!Number.isInteger(dias) || dias < 0 || dias > 365) {
      setErroModal('Informe quantos dias faltam usando um número inteiro (0 a 365).');
      return;
    }
    const prazo = new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString();
    adicionarEntrega({ titulo, prazo, concluida: false });
    setTituloEntrega('');
    setModalAberto(null);
  };

  const confirmarExclusao = (rotulo: string, onConfirmar: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(`Remover "${rotulo}"?`)) onConfirmar();
      return;
    }
    Alert.alert('Remover item', `Deseja remover "${rotulo}" da sua rotina?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: onConfirmar },
    ]);
  };

  const vazio = janelas.length === 0 && treinos.length === 0 && materias.length === 0;
  const diasPesadosAtuais = janelas.filter((j) => j.dia_pesado).map((j) => j.dia_semana);

  return (
    <Tela
      titulo="Semana"
      subtitulo="Sua base semanal"
      acaoDireita={
        <View style={styles.headerDireita}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir integrações"
            onPress={() => router.push('/integracoes')}
            style={[
              styles.btnIconeTopo,
              { backgroundColor: tema.backgroundElement, borderColor: tema.border },
            ]}>
            <Ionicons name="sync-outline" size={19} color={tema.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir meu perfil"
            onPress={() => router.push('/perfil')}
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
      {vazio ? (
        <Cartao>
          <ThemedText type="smallBold">Comece em 1 toque</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            Carregue um modelo pronto para testar ou configure cada aba abaixo.
          </ThemedText>
          <Botao icone="sparkles-outline" rotulo="Carregar exemplo" onPress={carregarExemplo} />
        </Cartao>
      ) : null}

      <SegmentedControl opcoes={ABAS} valor={aba} aoMudar={setAba} />

      {/* ABA TRABALHO */}
      {aba === 'trabalho' ? (
        <>
          {janelaBase ? (
            <Cartao>
              <View style={styles.linhaTopo}>
                <View style={styles.flex1}>
                  <ThemedText type="sectionLabel" themeColor="textSecondary">
                    Expediente Seg–Sex
                  </ThemedText>
                  <ThemedText type="monoTime" style={styles.valorGrande}>
                    {janelaBase.inicio} – {janelaBase.fim}
                  </ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    +{janelaBase.deslocamento_min} min de deslocamento na volta
                  </ThemedText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Editar horário de trabalho"
                  onPress={abrirModalTrabalho}
                  style={styles.btnAcaoLista}>
                  <Ionicons name="create-outline" size={20} color={tema.accentText} />
                </Pressable>
              </View>

              {diasPesadosAtuais.length > 0 ? (
                <View style={[styles.divisorSub, { borderTopColor: tema.border }]}>
                  <ThemedText type="caption" themeColor="textSecondary">
                    Dias pesados:{' '}
                    {diasPesadosAtuais
                      .map((d) => DIAS_UTEIS.find((u) => u.dia === d)?.rotulo)
                      .filter(Boolean)
                      .join(', ')}
                  </ThemedText>
                </View>
              ) : null}
            </Cartao>
          ) : (
            <EstadoVazio
              emCartao
              icone="briefcase-outline"
              titulo="Sem horário fixo"
              texto="Defina seu expediente para calcular o tempo livre automaticamente."
            />
          )}
          <Botao
            icone="create-outline"
            rotulo={janelaBase ? 'Editar horário de trabalho' : 'Definir horário de trabalho'}
            onPress={abrirModalTrabalho}
          />
        </>
      ) : null}

      {/* ABA TREINOS */}
      {aba === 'treinos' ? (
        <>
          {treinos.length === 0 ? (
            <EstadoVazio
              emCartao
              icone="barbell-outline"
              titulo="Nenhum treino"
              texto="Cadastre seus treinos com duração completa e versão express."
            />
          ) : (
            <GrupoLista titulo="Treinos cadastrados">
              {treinos.map((t, idx) => (
                <View
                  key={t.id}
                  style={[
                    styles.itemLista,
                    idx < treinos.length - 1 && { borderBottomWidth: 1, borderBottomColor: tema.border },
                  ]}>
                  <View style={[styles.pontoCat, { backgroundColor: tema.corpo }]} />
                  <View style={styles.flex1}>
                    <ThemedText type="smallBold">{t.nome}</ThemedText>
                    <ThemedText type="caption" themeColor="textSecondary">
                      {t.duracao_completa} min ({t.duracao_express} min express) ·{' '}
                      {t.dias_semana.map((d) => DIAS_SEMANA[d]?.curto).join(' ')}
                    </ThemedText>
                  </View>
                  <View style={styles.acoesItem}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Editar ${t.nome}`}
                      onPress={() => abrirModalTreino(t)}
                      style={styles.btnAcaoLista}>
                      <Ionicons name="create-outline" size={19} color={tema.textSecondary} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remover ${t.nome}`}
                      onPress={() => confirmarExclusao(t.nome, () => removerTreino(t.id))}
                      style={styles.btnAcaoLista}>
                      <Ionicons name="trash-outline" size={19} color={tema.textSecondary} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </GrupoLista>
          )}
          <Botao icone="add-outline" rotulo="Novo treino" onPress={() => abrirModalTreino()} />
        </>
      ) : null}

      {/* ABA ESTUDOS */}
      {aba === 'estudos' ? (
        <>
          {materias.length === 0 ? (
            <EstadoVazio
              emCartao
              icone="book-outline"
              titulo="Nenhuma matéria"
              texto="Adicione as matérias que você quer manter girando na semana."
            />
          ) : (
            <GrupoLista titulo="Matérias em rotação">
              {materias.map((m, idx) => (
                <View
                  key={m.id}
                  style={[
                    styles.itemLista,
                    idx < materias.length - 1 && { borderBottomWidth: 1, borderBottomColor: tema.border },
                  ]}>
                  <View style={[styles.pontoCat, { backgroundColor: tema.foco }]} />
                  <View style={styles.flex1}>
                    <ThemedText type="smallBold">{m.nome}</ThemedText>
                    <ThemedText type="caption" themeColor="textSecondary">
                      Prioridade {m.prioridade === 3 ? 'Alta' : m.prioridade === 2 ? 'Média' : 'Baixa'}
                    </ThemedText>
                  </View>
                  <View style={styles.acoesItem}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Editar ${m.nome}`}
                      onPress={() => abrirModalMateria(m)}
                      style={styles.btnAcaoLista}>
                      <Ionicons name="create-outline" size={19} color={tema.textSecondary} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remover ${m.nome}`}
                      onPress={() => confirmarExclusao(m.nome, () => removerMateria(m.id))}
                      style={styles.btnAcaoLista}>
                      <Ionicons name="trash-outline" size={19} color={tema.textSecondary} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </GrupoLista>
          )}
          <Botao icone="add-outline" rotulo="Nova matéria" onPress={() => abrirModalMateria()} />
        </>
      ) : null}

      {/* ABA ENTREGAS */}
      {aba === 'entregas' ? (
        <>
          {entregas.length === 0 ? (
            <EstadoVazio
              emCartao
              icone="flag-outline"
              titulo="Nenhuma entrega"
              texto="Adicione provas ou importe do Moodle/Classroom na aba Ajustes → Integrações."
            />
          ) : (
            <GrupoLista titulo="Provas e entregas">
              {entregas.map((e, idx) => (
                <View
                  key={e.id}
                  style={[
                    styles.itemLista,
                    idx < entregas.length - 1 && { borderBottomWidth: 1, borderBottomColor: tema.border },
                  ]}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={e.titulo}
                    accessibilityState={{ checked: e.concluida }}
                    onPress={() => alternarEntregaConcluida(e.id)}
                    style={[styles.flex1, styles.linhaCheck]}>
                    <Ionicons
                      name={e.concluida ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={e.concluida ? tema.corpo : tema.textSecondary}
                    />
                    <View style={styles.flex1}>
                      <ThemedText
                        type="smallBold"
                        style={
                          e.concluida
                            ? { textDecorationLine: 'line-through', color: tema.textSecondary }
                            : undefined
                        }>
                        {e.titulo}
                      </ThemedText>
                      {e.prazo ? (
                        <ThemedText type="caption" themeColor="textSecondary">
                          Prazo: {new Date(e.prazo).toLocaleDateString('pt-BR')}
                        </ThemedText>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remover ${e.titulo}`}
                    onPress={() => confirmarExclusao(e.titulo, () => removerEntrega(e.id))}
                    style={styles.btnAcaoLista}>
                    <Ionicons name="trash-outline" size={19} color={tema.textSecondary} />
                  </Pressable>
                </View>
              ))}
            </GrupoLista>
          )}
          <View style={{ gap: Spacing.two }}>
            <Botao
              icone="add-outline"
              rotulo="Nova entrega"
              onPress={() => {
                setErroModal(null);
                setTituloEntrega('');
                setDiasPrazo('1');
                setModalAberto('entregas');
              }}
            />
            <Botao
              icone="school-outline"
              rotulo="Importar do Moodle ou Classroom"
              variante="secundario"
              onPress={() => router.push('/integracoes')}
            />
          </View>
        </>
      ) : null}

      {/* BOTTOM SHEET RESPONSIVO COM TECLADO */}
      <Modal
        visible={modalAberto !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setModalAberto(null)}>
        <KeyboardAvoidingView
          style={styles.modalFundo}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={styles.modalBackdrop} onPress={() => setModalAberto(null)} />
          <SafeAreaView
            edges={['bottom']}
            style={[
              styles.modalSheet,
              { backgroundColor: tema.backgroundElement, borderColor: tema.border },
            ]}>
            <View style={[styles.alcaSheet, { backgroundColor: tema.borderFocus }]} />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalConteudo}>
              {modalAberto === 'trabalho' ? (
                <>
                  <ThemedText type="sectionTitle">Horário de trabalho (Seg–Sex)</ThemedText>
                  <View style={styles.linhaInputs}>
                    <View style={styles.colInput}>
                      <ThemedText type="caption" themeColor="textSecondary">
                        Início
                      </ThemedText>
                      <TextInput
                        value={inicioTrab}
                        onChangeText={setInicioTrab}
                        placeholder="08:00"
                        placeholderTextColor={tema.textSecondary}
                        style={estiloInput}
                      />
                    </View>
                    <View style={styles.colInput}>
                      <ThemedText type="caption" themeColor="textSecondary">
                        Fim
                      </ThemedText>
                      <TextInput
                        value={fimTrab}
                        onChangeText={setFimTrab}
                        placeholder="17:00"
                        placeholderTextColor={tema.textSecondary}
                        style={estiloInput}
                      />
                    </View>
                    <View style={styles.colInput}>
                      <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                        Volta (min)
                      </ThemedText>
                      <TextInput
                        value={deslocamento}
                        onChangeText={setDeslocamento}
                        keyboardType="numeric"
                        style={estiloInput}
                      />
                    </View>
                  </View>

                  <ThemedText type="caption" themeColor="textSecondary">
                    Dias pesados (app adapta automaticamente):
                  </ThemedText>
                  <View style={styles.linhaChips}>
                    {DIAS_UTEIS.map((d) => {
                      const ativo = diasPesados.includes(d.dia);
                      return (
                        <Pressable
                          key={d.dia}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: ativo }}
                          onPress={() => alternarDia(diasPesados, setDiasPesados, d.dia)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: ativo ? tema.accent : tema.background,
                              borderColor: ativo ? tema.accent : tema.border,
                            },
                          ]}>
                          <ThemedText
                            type="caption"
                            style={{ color: ativo ? tema.onAccent : tema.text, fontWeight: '600' }}>
                            {d.rotulo}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                  {erroModal ? <StatusBanner tipo="erro" mensagem={erroModal} /> : null}
                  <Botao rotulo="Salvar horário" onPress={() => void salvarTrabalho()} />
                </>
              ) : null}

              {modalAberto === 'treinos' ? (
                <>
                  <ThemedText type="sectionTitle">
                    {editandoTreinoId ? 'Editar treino' : 'Novo treino'}
                  </ThemedText>
                  <TextInput
                    value={nomeTreino}
                    onChangeText={setNomeTreino}
                    placeholder="Ex.: Musculação A, Corrida..."
                    placeholderTextColor={tema.textSecondary}
                    style={estiloInput}
                  />
                  <View style={styles.linhaInputs}>
                    <View style={styles.flex1}>
                      <ThemedText type="caption" themeColor="textSecondary">
                        Completo (min)
                      </ThemedText>
                      <TextInput
                        value={durCompleta}
                        onChangeText={setDurCompleta}
                        keyboardType="numeric"
                        style={estiloInput}
                      />
                    </View>
                    <View style={styles.flex1}>
                      <ThemedText type="caption" themeColor="textSecondary">
                        Express (min)
                      </ThemedText>
                      <TextInput
                        value={durExpress}
                        onChangeText={setDurExpress}
                        keyboardType="numeric"
                        style={estiloInput}
                      />
                    </View>
                  </View>
                  <ThemedText type="caption" themeColor="textSecondary">
                    Dias da semana:
                  </ThemedText>
                  <View style={styles.linhaChips}>
                    {DIAS_SEMANA.map((d) => {
                      const ativo = diasTreino.includes(d.dia);
                      return (
                        <Pressable
                          key={d.dia}
                          accessibilityRole="checkbox"
                          accessibilityLabel={d.rotulo}
                          accessibilityState={{ checked: ativo }}
                          onPress={() => alternarDia(diasTreino, setDiasTreino, d.dia)}
                          style={[
                            styles.chipDia,
                            {
                              backgroundColor: ativo ? tema.corpo : tema.background,
                              borderColor: ativo ? tema.corpo : tema.border,
                            },
                          ]}>
                          <ThemedText
                            type="caption"
                            style={{ color: ativo ? tema.onCorpo : tema.text, fontWeight: '700' }}>
                            {d.curto}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                  {erroModal ? <StatusBanner tipo="erro" mensagem={erroModal} /> : null}
                  <Botao rotulo="Salvar treino" onPress={salvarTreino} />
                </>
              ) : null}

              {modalAberto === 'estudos' ? (
                <>
                  <ThemedText type="sectionTitle">
                    {editandoMateriaId ? 'Editar matéria' : 'Nova matéria'}
                  </ThemedText>
                  <TextInput
                    value={nomeMateria}
                    onChangeText={setNomeMateria}
                    placeholder="Ex.: Cálculo II, Biologia..."
                    placeholderTextColor={tema.textSecondary}
                    style={estiloInput}
                  />
                  <ThemedText type="caption" themeColor="textSecondary">
                    Prioridade:
                  </ThemedText>
                  <View style={styles.linhaChips}>
                    {([3, 2, 1] as const).map((p) => {
                      const ativo = prioridade === p;
                      return (
                        <Pressable
                          key={p}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: ativo }}
                          onPress={() => setPrioridade(p)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: ativo ? tema.accent : tema.background,
                              borderColor: ativo ? tema.accent : tema.border,
                            },
                          ]}>
                          <ThemedText
                            type="caption"
                            style={{ color: ativo ? tema.onAccent : tema.text, fontWeight: '600' }}>
                            {p === 3 ? 'Alta' : p === 2 ? 'Média' : 'Baixa'}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                  {erroModal ? <StatusBanner tipo="erro" mensagem={erroModal} /> : null}
                  <Botao rotulo="Salvar matéria" onPress={salvarMateria} />
                </>
              ) : null}

              {modalAberto === 'entregas' ? (
                <>
                  <ThemedText type="sectionTitle">Nova prova ou entrega</ThemedText>
                  <TextInput
                    value={tituloEntrega}
                    onChangeText={setTituloEntrega}
                    placeholder="Ex.: Lista 4 de Física"
                    placeholderTextColor={tema.textSecondary}
                    style={estiloInput}
                  />
                  <ThemedText type="caption" themeColor="textSecondary">
                    Daqui a quantos dias:
                  </ThemedText>
                  <View style={styles.linhaChips}>
                    {[
                      { dias: '0', rotulo: 'Hoje' },
                      { dias: '1', rotulo: 'Amanhã' },
                      { dias: '3', rotulo: '3 dias' },
                      { dias: '7', rotulo: '7 dias' },
                    ].map((op) => {
                      const ativo = diasPrazo === op.dias;
                      return (
                        <Pressable
                          key={op.dias}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: ativo }}
                          onPress={() => setDiasPrazo(op.dias)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: ativo ? tema.accent : tema.background,
                              borderColor: ativo ? tema.accent : tema.border,
                            },
                          ]}>
                          <ThemedText
                            type="caption"
                            style={{ color: ativo ? tema.onAccent : tema.text, fontWeight: '600' }}>
                            {op.rotulo}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={diasPrazo}
                    onChangeText={setDiasPrazo}
                    keyboardType="numeric"
                    placeholder="Ou digite o nº de dias"
                    placeholderTextColor={tema.textSecondary}
                    style={estiloInput}
                  />
                  {erroModal ? <StatusBanner tipo="erro" mensagem={erroModal} /> : null}
                  <Botao rotulo="Salvar entrega" onPress={salvarEntrega} />
                </>
              ) : null}

              <Botao rotulo="Cancelar" variante="ghost" onPress={() => setModalAberto(null)} />
            </ScrollView>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    </Tela>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerDireita: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  btnIconeTopo: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnAvatar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linhaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  valorGrande: { fontSize: 22, lineHeight: 28, fontWeight: '700', marginTop: 2 },
  divisorSub: { borderTopWidth: 1, paddingTop: Spacing.two },
  itemLista: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.md,
  },
  pontoCat: { width: 8, height: 8, borderRadius: 4 },
  acoesItem: { flexDirection: 'row', alignItems: 'center' },
  btnAcaoLista: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linhaCheck: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 44 },
  modalFundo: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalBackdrop: { flex: 1 },
  modalSheet: {
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    maxHeight: '88%',
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  alcaSheet: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: Spacing.two,
  },
  modalConteudo: {
    padding: Spacing.three,
    gap: Spacing.md,
  },
  linhaInputs: { flexDirection: 'row', gap: Spacing.two },
  colInput: { flex: 1, minWidth: 72, gap: 4 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  linhaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipDia: {
    width: 42,
    height: 42,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
