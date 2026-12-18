import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Botao, Cartao, StatusBanner, type NomeIcone } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularNivel, calcularSequencia, somarBarras } from '@/lib/evolucao';
import { escolherFotoPerfil } from '@/lib/fotoPerfil';
import { dataLocalISO } from '@/lib/motor';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

const ICONES_AVATAR: { valor: string; rotulo: string; icone?: NomeIcone }[] = [
  { valor: '', rotulo: 'Iniciais' },
  { valor: 'rocket-outline', rotulo: 'Foguete', icone: 'rocket-outline' },
  { valor: 'flame-outline', rotulo: 'Fogo', icone: 'flame-outline' },
  { valor: 'book-outline', rotulo: 'Estudos', icone: 'book-outline' },
  { valor: 'barbell-outline', rotulo: 'Treino', icone: 'barbell-outline' },
  { valor: 'compass-outline', rotulo: 'Foco', icone: 'compass-outline' },
  { valor: 'flash-outline', rotulo: 'Energia', icone: 'flash-outline' },
  { valor: 'leaf-outline', rotulo: 'Calma', icone: 'leaf-outline' },
  { valor: 'headset-outline', rotulo: 'Música', icone: 'headset-outline' },
];

// Tons fechados com contraste >= 4.5:1 sobre texto branco (#FFFFFF)
const CORES_AVATAR = ['#4F46E5', '#15803D', '#C2410C', '#7E22CE', '#0E7490'];

export default function PerfilScreen() {
  const tema = useTheme();
  const { usuarioAtual, atualizarPerfil, erro, limparErro } = useAuth();
  const { treinos, materias, eventosXp } = useRotina();

  const [nome, setNome] = useState(usuarioAtual?.nome ?? '');
  const [objetivo, setObjetivo] = useState(usuarioAtual?.objetivo ?? '');
  const [bio, setBio] = useState(usuarioAtual?.bio ?? '');
  const [avatarIcone, setAvatarIcone] = useState(usuarioAtual?.avatarEmoji ?? '');
  const [avatarCor, setAvatarCor] = useState(usuarioAtual?.avatarCor ?? CORES_AVATAR[0]);
  const [avatarFoto, setAvatarFoto] = useState(usuarioAtual?.avatarFoto ?? '');
  const [carregandoFoto, setCarregandoFoto] = useState(false);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  useEffect(() => {
    limparErro();
  }, [limparErro]);

  useEffect(() => {
    if (!usuarioAtual) return;
    setNome(usuarioAtual.nome ?? '');
    setObjetivo(usuarioAtual.objetivo ?? '');
    setBio(usuarioAtual.bio ?? '');
    setAvatarIcone(usuarioAtual.avatarEmoji ?? '');
    setAvatarCor(usuarioAtual.avatarCor ?? CORES_AVATAR[0]);
    setAvatarFoto(usuarioAtual.avatarFoto ?? '');
  }, [
    usuarioAtual?.id,
    usuarioAtual?.nome,
    usuarioAtual?.objetivo,
    usuarioAtual?.bio,
    usuarioAtual?.avatarEmoji,
    usuarioAtual?.avatarCor,
    usuarioAtual?.avatarFoto,
  ]);

  const barras = somarBarras(eventosXp ?? []);
  const totalXp = barras.foco + barras.corpo + barras.consistencia;
  const { nivel } = calcularNivel(totalXp);
  const sequencia = calcularSequencia(eventosXp ?? [], dataLocalISO());

  const estiloInput = [
    styles.input,
    { backgroundColor: tema.background, color: tema.text, borderColor: tema.border },
  ];

  const selecionarFoto = async () => {
    if (carregandoFoto) return;
    setErroFoto(null);
    setMensagem(null);
    setCarregandoFoto(true);
    try {
      const novaFoto = await escolherFotoPerfil();
      if (novaFoto) {
        setAvatarFoto(novaFoto);
      }
    } catch (e) {
      setErroFoto(e instanceof Error ? e.message : 'Não foi possível carregar a foto.');
    } finally {
      setCarregandoFoto(false);
    }
  };

  const salvar = async () => {
    if (salvando) return;
    limparErro();
    setErroFoto(null);
    setMensagem(null);
    setSalvando(true);
    try {
      const ok = await atualizarPerfil({
        nome,
        objetivo,
        bio,
        avatarEmoji: avatarIcone,
        avatarCor,
        avatarFoto,
      });
      if (ok) setMensagem('Perfil salvo e sincronizado!');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Tela
      modal
      comTeclado
      titulo="Meu perfil"
      subtitulo="Identidade, objetivo e resumo"
      acaoDireita={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar perfil"
          onPress={() => {
            limparErro();
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          style={styles.btnFechar}>
          <Ionicons name="close" size={24} color={tema.textSecondary} />
        </Pressable>
      }>
      <Cartao>
        <View style={styles.cabecalhoPerfil}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Escolher foto de perfil"
            onPress={() => void selecionarFoto()}
            style={styles.avatarTouch}>
            <AvatarPerfil
              nome={nome || usuarioAtual?.nome}
              foto={avatarFoto}
              emoji={avatarIcone}
              cor={avatarCor}
              tamanho={64}
            />
            <View
              style={[
                styles.badgeCamera,
                { backgroundColor: tema.backgroundElement, borderColor: tema.border },
              ]}>
              <Ionicons name="camera" size={13} color={tema.text} />
            </View>
          </Pressable>
          <View style={styles.flex1}>
            <ThemedText type="smallBold" numberOfLines={1}>
              {nome.trim() || usuarioAtual?.nome || 'Usuário'}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
              {usuarioAtual?.email ?? 'Modo offline'}
            </ThemedText>
            {objetivo.trim() ? (
              <ThemedText type="caption" style={{ color: tema.accentText, marginTop: 2 }} numberOfLines={2}>
                {objetivo.trim()}
              </ThemedText>
            ) : null}
          </View>
        </View>

        <View style={[styles.metricasStrip, { borderTopColor: tema.border }]}>
          <View style={styles.metricaItem}>
            <ThemedText type="monoTime" style={styles.metricaNum}>
              Nv {nivel}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {totalXp} XP
            </ThemedText>
          </View>
          <View style={[styles.divisorVert, { backgroundColor: tema.border }]} />
          <View style={styles.metricaItem}>
            <ThemedText type="monoTime" style={styles.metricaNum}>
              {sequencia} d
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Sequência
            </ThemedText>
          </View>
          <View style={[styles.divisorVert, { backgroundColor: tema.border }]} />
          <View style={styles.metricaItem}>
            <ThemedText type="monoTime" style={styles.metricaNum}>
              {treinos.length}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Treinos
            </ThemedText>
          </View>
          <View style={[styles.divisorVert, { backgroundColor: tema.border }]} />
          <View style={styles.metricaItem}>
            <ThemedText type="monoTime" style={styles.metricaNum}>
              {materias.length}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Matérias
            </ThemedText>
          </View>
        </View>
      </Cartao>

      <Cartao>
        <ThemedText type="smallBold">Foto e avatar</ThemedText>
        <View style={styles.acoesFoto}>
          <View style={styles.btnCol}>
            <Botao
              icone="image-outline"
              rotulo={carregandoFoto ? 'Abrindo...' : avatarFoto ? 'Trocar foto' : 'Escolher foto'}
              variante="secundario"
              desabilitado={carregandoFoto}
              onPress={() => void selecionarFoto()}
            />
          </View>
          {avatarFoto ? (
            <View style={styles.btnCol}>
              <Botao
                icone="trash-outline"
                rotulo="Remover foto"
                variante="secundario"
                onPress={() => setAvatarFoto('')}
              />
            </View>
          ) : null}
        </View>
        {erroFoto ? <StatusBanner tipo="erro" mensagem={erroFoto} /> : null}
        <ThemedText type="caption" themeColor="textSecondary">
          {avatarFoto
            ? 'Foto selecionada (use "Salvar perfil" abaixo para gravar) ou personalize o avatar padrão:'
            : 'Ou escolha um ícone e cor para quando estiver sem foto:'}
        </ThemedText>
        <View style={styles.chipsWrap}>
          {ICONES_AVATAR.map((item) => {
            const ativo = avatarIcone === item.valor;
            return (
              <Pressable
                key={item.valor || 'iniciais'}
                accessibilityRole="radio"
                accessibilityLabel={item.rotulo}
                accessibilityState={{ selected: ativo }}
                onPress={() => setAvatarIcone(item.valor)}
                style={[
                  styles.iconeChip,
                  {
                    backgroundColor: ativo ? tema.accentSoft : tema.background,
                    borderColor: ativo ? tema.accent : tema.border,
                  },
                ]}>
                {item.icone ? (
                  <Ionicons
                    name={item.icone}
                    size={18}
                    color={ativo ? tema.accentText : tema.textSecondary}
                  />
                ) : (
                  <ThemedText
                    type="caption"
                    style={{ color: ativo ? tema.accentText : tema.textSecondary, fontWeight: '600' }}>
                    {item.rotulo}
                  </ThemedText>
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.coresWrap}>
          {CORES_AVATAR.map((cor, idx) => {
            const ativa = avatarCor === cor;
            return (
              <Pressable
                key={cor}
                accessibilityRole="radio"
                accessibilityLabel={`Cor de avatar ${idx + 1}`}
                accessibilityState={{ selected: ativa }}
                onPress={() => setAvatarCor(cor)}
                style={styles.btnCor}>
                <View
                  style={[
                    styles.bolinhaCor,
                    {
                      backgroundColor: cor,
                      borderWidth: ativa ? 3 : 0,
                      borderColor: tema.text,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      </Cartao>

      <Cartao>
        <ThemedText type="smallBold">Dados do perfil</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          Nome de exibição
        </ThemedText>
        <TextInput
          value={nome}
          onChangeText={setNome}
          placeholder="Seu nome"
          placeholderTextColor={tema.textSecondary}
          style={estiloInput}
        />

        <ThemedText type="caption" themeColor="textSecondary">
          Objetivo atual
        </ThemedText>
        <TextInput
          value={objetivo}
          onChangeText={setObjetivo}
          placeholder="Ex.: Conciliar trabalho, Cálculo II e treino 4x"
          placeholderTextColor={tema.textSecondary}
          style={estiloInput}
        />

        <ThemedText type="caption" themeColor="textSecondary">
          Sobre sua rotina / curso
        </ThemedText>
        <TextInput
          value={bio}
          onChangeText={setBio}
          placeholder="Ex.: Estudo à noite, foco melhor ouvindo lo-fi"
          placeholderTextColor={tema.textSecondary}
          multiline
          style={[estiloInput, styles.bioInput]}
        />

        {erro ? <StatusBanner tipo="erro" mensagem={erro} /> : null}
        {mensagem ? <StatusBanner tipo="sucesso" mensagem={mensagem} /> : null}

        <Botao
          icone="checkmark"
          rotulo={salvando ? 'Salvando...' : 'Salvar perfil'}
          desabilitado={salvando}
          onPress={() => void salvar()}
        />
      </Cartao>
    </Tela>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  btnFechar: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cabecalhoPerfil: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  avatarTouch: { position: 'relative' },
  badgeCamera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acoesFoto: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  btnCol: { flex: 1, minWidth: 132 },
  metricasStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: Spacing.md,
  },
  metricaItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricaNum: { fontSize: 15, fontWeight: '700' },
  divisorVert: { width: 1, height: 26 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  iconeChip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coresWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  btnCor: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bolinhaCor: { width: 30, height: 30, borderRadius: 15 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  bioInput: { minHeight: 78, textAlignVertical: 'top' },
});
