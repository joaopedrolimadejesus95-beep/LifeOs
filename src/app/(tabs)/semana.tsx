import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Botao, Cartao, EstadoVazio } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { agendarRitualFimExpediente } from '@/lib/notificacoes';
import { useRotina } from '@/stores/rotina';

type AbaSemana = 'trabalho' | 'treinos' | 'estudos' | 'entregas';

const ABAS: { id: AbaSemana; rotulo: string }[] = [
  { id: 'trabalho', rotulo: 'Trabalho' },
  { id: 'treinos', rotulo: 'Treinos' },
  { id: 'estudos', rotulo: 'Estudos' },
  { id: 'entregas', rotulo: 'Entregas' },
];

const DIAS_CURTOS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DIAS_UTEIS = [
  { dia: 1, rotulo: 'Seg' },
  { dia: 2, rotulo: 'Ter' },
  { dia: 3, rotulo: 'Qua' },
  { dia: 4, rotulo: 'Qui' },
  { dia: 5, rotulo: 'Sex' },
];

export default function SemanaScreen() {
  const tema = useTheme();
  const [aba, setAba] = useState<AbaSemana>('trabalho');
  const [modalAberto, setModalAberto] = useState<AbaSemana | null>(null);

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
    limparTudo,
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
    setInicioTrab(janelaBase?.inicio ?? '09:00');
    setFimTrab(janelaBase?.fim ?? '18:00');
    setDeslocamento(String(janelaBase?.deslocamento_min ?? 30));
    setDiasPesados(janelas.filter((j) => j.dia_pesado).map((j) => j.dia_semana));
    setModalAberto('trabalho');
  };

  const salvarTrabalho = async () => {
    const desl = Math.max(0, Number(deslocamento) || 0);
    aplicarHorarioPadraoSemana(
      inicioTrab.trim() || '09:00',
      fimTrab.trim() || '18:00',
      desl,
      diasPesados
    );
    await agendarRitualFimExpediente(fimTrab.trim() || '18:00');
    setModalAberto(null);
  };

  const abrirModalTreino = (t?: (typeof treinos)[number]) => {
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
    if (!nome) return;
    const dados = {
      nome,
      duracao_completa: Math.max(10, Number(durCompleta) || 50),
      duracao_express: Math.max(5, Number(durExpress) || 20),
      dias_semana: diasTreino.length > 0 ? diasTreino : [1, 3, 5],
    };
    if (editandoTreinoId) atualizarTreino(editandoTreinoId, dados);
    else adicionarTreino(dados);
    setModalAberto(null);
  };

  const abrirModalMateria = (m?: (typeof materias)[number]) => {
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
    if (!nome) return;
    if (editandoMateriaId) atualizarMateria(editandoMateriaId, { nome, prioridade });
    else adicionarMateria({ nome, prioridade });
    setModalAberto(null);
  };

  const salvarEntrega = () => {
    const titulo = tituloEntrega.trim();
    if (!titulo) return;
    const dias = Math.max(0, Number(diasPrazo) || 1);
    const prazo = new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString();
    adicionarEntrega({ titulo, prazo, concluida: false });
    setTituloEntrega('');
    setModalAberto(null);
  };

  const confirmarLimparTudo = () => {
    if (Platform.OS === 'web') {
      limparTudo();
      return;
    }
    Alert.alert('Limpar rotina?', 'Isso apaga sua rotina salva neste aparelho.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Limpar tudo', style: 'destructive', onPress: limparTudo },
    ]);
  };

  const vazio = janelas.length === 0 && treinos.length === 0 && materias.length === 0;
  const diasPesadosAtuais = janelas.filter((j) => j.dia_pesado).map((j) => j.dia_semana);

  return (
    <Tela
      titulo="Semana"
      subtitulo="Sua base semanal"
      acaoDireita={
        <Pressable
          onPress={() => router.push('/integracoes')}
          style={[styles.btnIconeTopo, { backgroundColor: tema.backgroundElement, borderColor: tema.border }]}>
          <Ionicons name="options-outline" size={20} color={tema.text} />
        </Pressable>
      }>
      {vazio ? (
        <Cartao>
          <ThemedText type="smallBold">Comece em 1 toque</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Carregue um modelo pronto para testar ou configure cada aba abaixo.
          </ThemedText>
          <Botao icone="sparkles-outline" rotulo="Carregar exemplo" onPress={carregarExemplo} />
        </Cartao>
      ) : null}

      {/* Segmented Control */}
      <View
        style={[
          styles.segmentos,
          { backgroundColor: tema.backgroundElement, borderColor: tema.border },
        ]}>
        {ABAS.map((item) => {
          const ativo = aba === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setAba(item.id)}
              style={[
                styles.segItem,
                ativo && { backgroundColor: tema.accentSoft },
              ]}>
              <ThemedText
                style={[
                  styles.segTexto,
                  { color: ativo ? tema.text : tema.textSecondary, fontWeight: ativo ? '600' : '500' },
                ]}>
                {item.rotulo}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {/* ABA TRABALHO */}
      {aba === 'trabalho' ? (
        <>
          {janelaBase ? (
            <Cartao corBordaLateral={tema.accent}>
              <View style={styles.linhaTopo}>
                <View style={styles.flex1}>
                  <ThemedText type="small" themeColor="textSecondary">
                    EXPEDIENTE SEG–SEX
                  </ThemedText>
                  <ThemedText style={styles.valorGrande}>
                    {janelaBase.inicio} – {janelaBase.fim}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    +{janelaBase.deslocamento_min} min de volta
                  </ThemedText>
                </View>
                <Pressable onPress={abrirModalTrabalho} hitSlop={8}>
                  <Ionicons name="create-outline" size={20} color={tema.accent} />
                </Pressable>
              </View>
              {diasPesadosAtuais.length > 0 ? (
                <View style={styles.linhaChips}>
                  {diasPesadosAtuais.map((d) => (
                    <View key={d} style={[styles.badge, { backgroundColor: tema.backgroundSelected }]}>
                      <ThemedText style={[styles.badgeTexto, { color: tema.energiaMedia }]}>
                        {DIAS_UTEIS.find((u) => u.dia === d)?.rotulo} pesado
                      </ThemedText>
                    </View>
                  ))}
                </View>
              ) : null}
            </Cartao>
          ) : (
            <EstadoVazio
              icone="briefcase-outline"
              titulo="Sem horário cadastrado"
              texto="Defina seu expediente para o app encaixar treinos e estudos nas janelas livres."
            />
          )}
          <Botao
            icone={janelaBase ? 'create-outline' : 'add-outline'}
            rotulo={janelaBase ? 'Ajustar horário' : 'Definir horário de trabalho'}
            onPress={abrirModalTrabalho}
          />
        </>
      ) : null}

      {/* ABA TREINOS */}
      {aba === 'treinos' ? (
        <>
          {treinos.length === 0 ? (
            <EstadoVazio
              icone="barbell-outline"
              titulo="Nenhum treino"
              texto="Cadastre seus treinos com duração completa e versão express."
            />
          ) : (
            treinos.map((t) => (
              <Cartao key={t.id} corBordaLateral={tema.corpo}>
                <View style={styles.linhaTopo}>
                  <View style={styles.flex1}>
                    <ThemedText type="smallBold">{t.nome}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t.duracao_completa} min · express {t.duracao_express} min ·{' '}
                      {t.dias_semana.map((d) => DIAS_CURTOS[d]).join(' ')}
                    </ThemedText>
                  </View>
                  <View style={styles.acoesItem}>
                    <Pressable onPress={() => abrirModalTreino(t)} hitSlop={8}>
                      <Ionicons name="create-outline" size={19} color={tema.accent} />
                    </Pressable>
                    <Pressable onPress={() => removerTreino(t.id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={19} color={tema.textSecondary} />
                    </Pressable>
                  </View>
                </View>
              </Cartao>
            ))
          )}
          <Botao icone="add-outline" rotulo="Novo treino" onPress={() => abrirModalTreino()} />
        </>
      ) : null}

      {/* ABA ESTUDOS */}
      {aba === 'estudos' ? (
        <>
          {materias.length === 0 ? (
            <EstadoVazio
              icone="book-outline"
              titulo="Nenhuma matéria"
              texto="Adicione suas matérias para o LifeOs alternar nos dias livres."
            />
          ) : (
            materias.map((m) => (
              <Cartao key={m.id} corBordaLateral={tema.foco}>
                <View style={styles.linhaTopo}>
                  <View style={styles.flex1}>
                    <ThemedText type="smallBold">{m.nome}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      Prioridade {m.prioridade === 3 ? 'Alta' : m.prioridade === 2 ? 'Média' : 'Baixa'}
                    </ThemedText>
                  </View>
                  <View style={styles.acoesItem}>
                    <Pressable onPress={() => abrirModalMateria(m)} hitSlop={8}>
                      <Ionicons name="create-outline" size={19} color={tema.accent} />
                    </Pressable>
                    <Pressable onPress={() => removerMateria(m.id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={19} color={tema.textSecondary} />
                    </Pressable>
                  </View>
                </View>
              </Cartao>
            ))
          )}
          <Botao icone="add-outline" rotulo="Nova matéria" onPress={() => abrirModalMateria()} />
        </>
      ) : null}

      {/* ABA ENTREGAS */}
      {aba === 'entregas' ? (
        <>
          {entregas.length === 0 ? (
            <EstadoVazio
              icone="flag-outline"
              titulo="Nenhuma entrega"
              texto="Adicione provas ou importe direto do Moodle / Classroom nas configurações."
            />
          ) : (
            entregas.map((e) => (
              <Cartao key={e.id} corBordaLateral={tema.consistencia}>
                <View style={styles.linhaTopo}>
                  <Pressable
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
                            ? { textDecorationLine: 'line-through', opacity: 0.5 }
                            : undefined
                        }>
                        {e.titulo}
                      </ThemedText>
                      {e.prazo ? (
                        <ThemedText type="small" themeColor="textSecondary">
                          {new Date(e.prazo).toLocaleDateString('pt-BR')}
                        </ThemedText>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable onPress={() => removerEntrega(e.id)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={19} color={tema.textSecondary} />
                  </Pressable>
                </View>
              </Cartao>
            ))
          )}
          <Botao
            icone="add-outline"
            rotulo="Nova entrega"
            onPress={() => {
              setTituloEntrega('');
              setDiasPrazo('1');
              setModalAberto('entregas');
            }}
          />
        </>
      ) : null}

      <View style={styles.rodape}>
        <Botao
          icone="sync-outline"
          rotulo="Integrações, Spotify e E-mail"
          variante="secundario"
          onPress={() => router.push('/integracoes')}
        />
        {!vazio ? (
          <Botao
            icone="trash-outline"
            rotulo="Limpar tudo"
            variante="ghost"
            onPress={confirmarLimparTudo}
          />
        ) : null}
      </View>

      {/* MODAL ÚNICO LIMPO */}
      <Modal
        visible={modalAberto !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setModalAberto(null)}>
        <View style={styles.modalFundo}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: tema.backgroundElement, borderColor: tema.border },
            ]}>
            {modalAberto === 'trabalho' ? (
              <>
                <ThemedText type="smallBold">Horário de trabalho (Seg–Sex)</ThemedText>
                <View style={styles.linhaInputs}>
                  <View style={styles.flex1}>
                    <ThemedText type="small" themeColor="textSecondary">
                      Início
                    </ThemedText>
                    <TextInput value={inicioTrab} onChangeText={setInicioTrab} style={estiloInput} />
                  </View>
                  <View style={styles.flex1}>
                    <ThemedText type="small" themeColor="textSecondary">
                      Fim
                    </ThemedText>
                    <TextInput value={fimTrab} onChangeText={setFimTrab} style={estiloInput} />
                  </View>
                  <View style={styles.flex1}>
                    <ThemedText type="small" themeColor="textSecondary">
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
                <ThemedText type="small" themeColor="textSecondary">
                  Dias mais pesados:
                </ThemedText>
                <View style={styles.linhaChips}>
                  {DIAS_UTEIS.map(({ dia, rotulo }) => {
                    const ativo = diasPesados.includes(dia);
                    return (
                      <Pressable
                        key={dia}
                        onPress={() => alternarDia(diasPesados, setDiasPesados, dia)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: ativo ? tema.energiaMedia : tema.backgroundSelected,
                          },
                        ]}>
                        <ThemedText type="small" style={ativo ? { color: '#0B0D11' } : undefined}>
                          {rotulo}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <Botao rotulo="Salvar" onPress={() => void salvarTrabalho()} />
              </>
            ) : null}

            {modalAberto === 'treinos' ? (
              <>
                <ThemedText type="smallBold">
                  {editandoTreinoId ? 'Editar treino' : 'Novo treino'}
                </ThemedText>
                <TextInput
                  value={nomeTreino}
                  onChangeText={setNomeTreino}
                  placeholder="Ex.: Treino A · Superiores"
                  placeholderTextColor={tema.textSecondary}
                  style={estiloInput}
                />
                <View style={styles.linhaInputs}>
                  <View style={styles.flex1}>
                    <ThemedText type="small" themeColor="textSecondary">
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
                    <ThemedText type="small" themeColor="textSecondary">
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
                <View style={styles.linhaChips}>
                  {DIAS_CURTOS.map((letra, idx) => {
                    const ativo = diasTreino.includes(idx);
                    return (
                      <Pressable
                        key={idx}
                        onPress={() => alternarDia(diasTreino, setDiasTreino, idx)}
                        style={[
                          styles.chipDia,
                          { backgroundColor: ativo ? tema.corpo : tema.backgroundSelected },
                        ]}>
                        <ThemedText type="small" style={ativo ? { color: '#0B0D11' } : undefined}>
                          {letra}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <Botao rotulo="Salvar treino" onPress={salvarTreino} />
              </>
            ) : null}

            {modalAberto === 'estudos' ? (
              <>
                <ThemedText type="smallBold">
                  {editandoMateriaId ? 'Editar matéria' : 'Nova matéria'}
                </ThemedText>
                <TextInput
                  value={nomeMateria}
                  onChangeText={setNomeMateria}
                  placeholder="Ex.: Cálculo II"
                  placeholderTextColor={tema.textSecondary}
                  style={estiloInput}
                />
                <View style={styles.linhaChips}>
                  {([1, 2, 3] as const).map((p) => {
                    const ativo = prioridade === p;
                    const rotulo = p === 3 ? 'Alta' : p === 2 ? 'Média' : 'Baixa';
                    return (
                      <Pressable
                        key={p}
                        onPress={() => setPrioridade(p)}
                        style={[
                          styles.chip,
                          { backgroundColor: ativo ? tema.foco : tema.backgroundSelected },
                        ]}>
                        <ThemedText type="small" style={ativo ? { color: '#FFFFFF' } : undefined}>
                          {rotulo}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <Botao rotulo="Salvar matéria" onPress={salvarMateria} />
              </>
            ) : null}

            {modalAberto === 'entregas' ? (
              <>
                <ThemedText type="smallBold">Nova entrega / prova</ThemedText>
                <TextInput
                  value={tituloEntrega}
                  onChangeText={setTituloEntrega}
                  placeholder="Ex.: Trabalho de Banco de Dados"
                  placeholderTextColor={tema.textSecondary}
                  style={estiloInput}
                />
                <View style={styles.linhaChips}>
                  {[
                    { label: 'Hoje', dias: '0' },
                    { label: 'Amanhã', dias: '1' },
                    { label: '3 dias', dias: '3' },
                    { label: '7 dias', dias: '7' },
                  ].map((op) => {
                    const ativo = diasPrazo === op.dias;
                    return (
                      <Pressable
                        key={op.dias}
                        onPress={() => setDiasPrazo(op.dias)}
                        style={[
                          styles.chip,
                          { backgroundColor: ativo ? tema.accent : tema.backgroundSelected },
                        ]}>
                        <ThemedText type="small" style={ativo ? { color: '#FFFFFF' } : undefined}>
                          {op.label}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <Botao rotulo="Salvar entrega" onPress={salvarEntrega} />
              </>
            ) : null}

            <Botao rotulo="Cancelar" variante="ghost" onPress={() => setModalAberto(null)} />
          </View>
        </View>
      </Modal>
    </Tela>
  );
}

const styles = StyleSheet.create({
  btnIconeTopo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentos: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  segTexto: { fontSize: 13 },
  linhaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  flex1: { flex: 1 },
  valorGrande: { fontSize: 22, lineHeight: 28, fontWeight: 700, marginTop: 2 },
  acoesItem: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  linhaCheck: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  linhaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  badge: { borderRadius: 8, paddingVertical: 4, paddingHorizontal: 10 },
  badgeTexto: { fontSize: 12, fontWeight: '600' },
  rodape: { marginTop: Spacing.two, gap: Spacing.two },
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
  linhaInputs: { flexDirection: 'row', gap: Spacing.two },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
    fontSize: 15,
  },
  chip: { borderRadius: 20, paddingVertical: 7, paddingHorizontal: 14 },
  chipDia: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
