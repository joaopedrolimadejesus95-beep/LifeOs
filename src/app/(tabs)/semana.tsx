import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Botao, Cartao } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { agendarRitualFimExpediente } from '@/lib/notificacoes';
import { useRotina } from '@/stores/rotina';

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
  const [avisoTrab, setAvisoTrab] = useState<string | null>(null);

  // Novo / editar treino
  const [editandoTreinoId, setEditandoTreinoId] = useState<string | null>(null);
  const [nomeTreino, setNomeTreino] = useState('');
  const [durCompleta, setDurCompleta] = useState('50');
  const [durExpress, setDurExpress] = useState('20');
  const [diasTreino, setDiasTreino] = useState<number[]>([1, 3, 5]);

  // Nova / editar matéria
  const [editandoMateriaId, setEditandoMateriaId] = useState<string | null>(null);
  const [nomeMateria, setNomeMateria] = useState('');
  const [prioridade, setPrioridade] = useState<1 | 2 | 3>(2);

  // Nova entrega
  const [tituloEntrega, setTituloEntrega] = useState('');
  const [diasPrazo, setDiasPrazo] = useState('1');

  const estiloInput = [
    styles.input,
    {
      backgroundColor: tema.background,
      color: tema.text,
      borderColor: tema.backgroundSelected,
    },
  ];

  const alternarDia = (lista: number[], setLista: (v: number[]) => void, dia: number) => {
    setLista(lista.includes(dia) ? lista.filter((d) => d !== dia) : [...lista, dia]);
  };

  const salvarTrabalho = async () => {
    const desl = Math.max(0, Number(deslocamento) || 0);
    aplicarHorarioPadraoSemana(inicioTrab.trim() || '09:00', fimTrab.trim() || '18:00', desl, diasPesados);
    const agendou = await agendarRitualFimExpediente(fimTrab.trim() || '18:00');
    setAvisoTrab(
      agendou
        ? 'Horário salvo e lembrete de fim de expediente ativado.'
        : 'Horário salvo para segunda a sexta.'
    );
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
    if (editandoTreinoId) {
      atualizarTreino(editandoTreinoId, dados);
      setEditandoTreinoId(null);
    } else {
      adicionarTreino(dados);
    }
    setNomeTreino('');
    setDurCompleta('50');
    setDurExpress('20');
  };

  const iniciarEdicaoTreino = (t: (typeof treinos)[number]) => {
    setEditandoTreinoId(t.id);
    setNomeTreino(t.nome);
    setDurCompleta(String(t.duracao_completa));
    setDurExpress(String(t.duracao_express));
    setDiasTreino(t.dias_semana);
  };

  const salvarMateria = () => {
    const nome = nomeMateria.trim();
    if (!nome) return;
    if (editandoMateriaId) {
      atualizarMateria(editandoMateriaId, { nome, prioridade });
      setEditandoMateriaId(null);
    } else {
      adicionarMateria({ nome, prioridade });
    }
    setNomeMateria('');
    setPrioridade(2);
  };

  const iniciarEdicaoMateria = (m: (typeof materias)[number]) => {
    setEditandoMateriaId(m.id);
    setNomeMateria(m.nome);
    setPrioridade(m.prioridade);
  };

  const criarEntrega = () => {
    const titulo = tituloEntrega.trim();
    if (!titulo) return;
    const dias = Math.max(0, Number(diasPrazo) || 1);
    const prazo = new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString();
    adicionarEntrega({ titulo, prazo, concluida: false });
    setTituloEntrega('');
  };

  const confirmarLimparTudo = () => {
    if (Platform.OS === 'web') {
      limparTudo();
      return;
    }
    Alert.alert(
      'Limpar rotina?',
      'Isso vai apagar seu horário, treinos, matérias e entregas salvos neste aparelho.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Limpar tudo', style: 'destructive', onPress: limparTudo },
      ]
    );
  };

  const vazio = janelas.length === 0 && treinos.length === 0 && materias.length === 0;

  return (
    <Tela titulo="Minha semana" subtitulo="Configure uma vez; o dia a dia se adapta">
      {vazio ? (
        <Cartao>
          <ThemedText type="smallBold">Quer testar rápido?</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Preencha um modelo pronto (trabalho 9h–18h, treinos A/B e matérias) ou cadastre abaixo.
          </ThemedText>
          <Botao rotulo="Carregar rotina de exemplo" onPress={carregarExemplo} />
        </Cartao>
      ) : null}

      {/* Trabalho */}
      <Cartao>
        <ThemedText type="smallBold">💼 Trabalho (Seg–Sex)</ThemedText>
        <View style={styles.linhaInputs}>
          <View style={styles.campo}>
            <ThemedText type="small" themeColor="textSecondary">
              Início
            </ThemedText>
            <TextInput
              value={inicioTrab}
              onChangeText={setInicioTrab}
              placeholder="09:00"
              placeholderTextColor={tema.textSecondary}
              style={estiloInput}
            />
          </View>
          <View style={styles.campo}>
            <ThemedText type="small" themeColor="textSecondary">
              Fim
            </ThemedText>
            <TextInput
              value={fimTrab}
              onChangeText={setFimTrab}
              placeholder="18:00"
              placeholderTextColor={tema.textSecondary}
              style={estiloInput}
            />
          </View>
          <View style={styles.campo}>
            <ThemedText type="small" themeColor="textSecondary">
              Volta (min)
            </ThemedText>
            <TextInput
              value={deslocamento}
              onChangeText={setDeslocamento}
              keyboardType="numeric"
              placeholder="30"
              placeholderTextColor={tema.textSecondary}
              style={estiloInput}
            />
          </View>
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          Dias que costumam ser mais pesados (sugerem Modo Reduzido):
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
                  { backgroundColor: ativo ? tema.energiaMedia : tema.backgroundSelected },
                ]}>
                <ThemedText type="small" style={ativo ? { color: '#FFFFFF' } : undefined}>
                  {rotulo}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        <Botao rotulo="Salvar horário de trabalho" onPress={salvarTrabalho} />
        {avisoTrab ? (
          <ThemedText type="small" themeColor="textSecondary">
            {avisoTrab}
          </ThemedText>
        ) : null}
      </Cartao>

      {/* Treinos */}
      <Cartao>
        <ThemedText type="smallBold">💪 Treinos (Plano A e Plano B)</ThemedText>
        {treinos.map((t) => (
          <View key={t.id} style={[styles.itemLista, { borderColor: tema.backgroundSelected }]}>
            <View style={styles.flex1}>
              <ThemedText type="smallBold">{t.nome}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t.duracao_completa} min (completo) · {t.duracao_express} min (express) ·{' '}
                {t.dias_semana.map((d) => DIAS_CURTOS[d]).join(' ')}
              </ThemedText>
            </View>
            <Pressable onPress={() => iniciarEdicaoTreino(t)} hitSlop={8}>
              <ThemedText type="small" themeColor="accent">
                Editar
              </ThemedText>
            </Pressable>
            <Pressable onPress={() => removerTreino(t.id)} hitSlop={8}>
              <ThemedText type="small" themeColor="textSecondary">
                Remover
              </ThemedText>
            </Pressable>
          </View>
        ))}

        <TextInput
          value={nomeTreino}
          onChangeText={setNomeTreino}
          placeholder="Ex.: Treino A · Superiores"
          placeholderTextColor={tema.textSecondary}
          style={estiloInput}
        />
        <View style={styles.linhaInputs}>
          <View style={styles.campo}>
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
          <View style={styles.campo}>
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
                <ThemedText type="small" style={ativo ? { color: '#FFFFFF' } : undefined}>
                  {letra}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
        <Botao
          rotulo={editandoTreinoId ? 'Salvar alterações do treino' : 'Adicionar treino'}
          variante={editandoTreinoId ? 'primario' : 'secundario'}
          onPress={salvarTreino}
        />
        {editandoTreinoId ? (
          <Botao
            rotulo="Cancelar edição"
            variante="secundario"
            onPress={() => {
              setEditandoTreinoId(null);
              setNomeTreino('');
            }}
          />
        ) : null}
      </Cartao>

      {/* Matérias */}
      <Cartao>
        <ThemedText type="smallBold">📚 Matérias de estudo</ThemedText>
        {materias.map((m) => (
          <View key={m.id} style={[styles.itemLista, { borderColor: tema.backgroundSelected }]}>
            <View style={styles.flex1}>
              <ThemedText type="smallBold">{m.nome}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Prioridade {m.prioridade === 3 ? 'Alta' : m.prioridade === 2 ? 'Média' : 'Baixa'}
              </ThemedText>
            </View>
            <Pressable onPress={() => iniciarEdicaoMateria(m)} hitSlop={8}>
              <ThemedText type="small" themeColor="accent">
                Editar
              </ThemedText>
            </Pressable>
            <Pressable onPress={() => removerMateria(m.id)} hitSlop={8}>
              <ThemedText type="small" themeColor="textSecondary">
                Remover
              </ThemedText>
            </Pressable>
          </View>
        ))}

        <TextInput
          value={nomeMateria}
          onChangeText={setNomeMateria}
          placeholder="Ex.: Cálculo II ou Inglês"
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
                  Prioridade {rotulo}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
        <Botao
          rotulo={editandoMateriaId ? 'Salvar alterações da matéria' : 'Adicionar matéria'}
          variante={editandoMateriaId ? 'primario' : 'secundario'}
          onPress={salvarMateria}
        />
        {editandoMateriaId ? (
          <Botao
            rotulo="Cancelar edição"
            variante="secundario"
            onPress={() => {
              setEditandoMateriaId(null);
              setNomeMateria('');
            }}
          />
        ) : null}
      </Cartao>

      {/* Entregas */}
      <Cartao>
        <ThemedText type="smallBold">📌 Próximas entregas</ThemedText>
        {entregas.map((e) => (
          <View key={e.id} style={[styles.itemLista, { borderColor: tema.backgroundSelected }]}>
            <Pressable onPress={() => alternarEntregaConcluida(e.id)} style={styles.flex1}>
              <ThemedText
                type="smallBold"
                style={e.concluida ? { textDecorationLine: 'line-through', opacity: 0.6 } : undefined}>
                {e.concluida ? '✓ ' : '○ '}
                {e.titulo}
              </ThemedText>
              {e.prazo ? (
                <ThemedText type="small" themeColor="textSecondary">
                  Prazo: {new Date(e.prazo).toLocaleDateString('pt-BR')}
                </ThemedText>
              ) : null}
            </Pressable>
            <Pressable onPress={() => removerEntrega(e.id)} hitSlop={8}>
              <ThemedText type="small" themeColor="textSecondary">
                Remover
              </ThemedText>
            </Pressable>
          </View>
        ))}

        <TextInput
          value={tituloEntrega}
          onChangeText={setTituloEntrega}
          placeholder="Ex.: Trabalho de Banco de Dados"
          placeholderTextColor={tema.textSecondary}
          style={estiloInput}
        />
        <View style={styles.linhaInputs}>
          <View style={styles.campo}>
            <ThemedText type="small" themeColor="textSecondary">
              Prazo rápido:
            </ThemedText>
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
          </View>
        </View>
        <Botao rotulo="Adicionar entrega" variante="secundario" onPress={criarEntrega} />
      </Cartao>

      <Botao
        rotulo="⚙️ Integrações, Spotify e E-mail"
        variante="secundario"
        onPress={() => router.push('/integracoes')}
      />

      {!vazio ? (
        <Botao rotulo="Limpar tudo (recomeçar)" variante="secundario" onPress={confirmarLimparTudo} />
      ) : null}
    </Tela>
  );
}

const styles = StyleSheet.create({
  linhaInputs: { flexDirection: 'row', gap: Spacing.two },
  campo: { flex: 1, gap: Spacing.one },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  linhaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Spacing.five, paddingVertical: 6, paddingHorizontal: Spacing.three },
  chipDia: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLista: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
  },
  flex1: { flex: 1 },
});
