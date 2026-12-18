import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Botao, Cartao } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularNivel, calcularSequencia, somarBarras } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

const EMOJIS_AVATAR = ['', '🚀', '🔥', '📚', '💪', '🎯', '⚡', '🌿', '🎧'];
const CORES_AVATAR = ['#4F6BED', '#16A34A', '#EA580C', '#9333EA', '#0891B2'];

export default function PerfilScreen() {
  const tema = useTheme();
  const { usuarioAtual, atualizarPerfil, erro, limparErro } = useAuth();
  const { treinos, materias, eventosXp } = useRotina();

  const [nome, setNome] = useState(usuarioAtual?.nome ?? '');
  const [objetivo, setObjetivo] = useState(usuarioAtual?.objetivo ?? '');
  const [bio, setBio] = useState(usuarioAtual?.bio ?? '');
  const [avatarEmoji, setAvatarEmoji] = useState(usuarioAtual?.avatarEmoji ?? '');
  const [avatarCor, setAvatarCor] = useState(usuarioAtual?.avatarCor ?? CORES_AVATAR[0]);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const barras = somarBarras(eventosXp ?? []);
  const totalXp = barras.foco + barras.corpo + barras.consistencia;
  const { nivel } = calcularNivel(totalXp);
  const sequencia = calcularSequencia(eventosXp ?? [], dataLocalISO());

  const estiloInput = [
    styles.input,
    { backgroundColor: tema.background, color: tema.text, borderColor: tema.border },
  ];

  const salvar = async () => {
    if (salvando) return;
    limparErro();
    setMensagem(null);
    setSalvando(true);
    try {
      const ok = await atualizarPerfil({
        nome,
        objetivo,
        bio,
        avatarEmoji,
        avatarCor,
      });
      if (ok) setMensagem('✓ Perfil salvo e sincronizado!');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Tela
      titulo="Meu perfil"
      subtitulo="Identidade, objetivo e estatísticas"
      acaoDireita={
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="close" size={24} color={tema.textSecondary} />
        </Pressable>
      }>
      <Cartao corBordaLateral={avatarCor}>
        <View style={styles.cabecalhoPerfil}>
          <AvatarPerfil nome={nome || usuarioAtual?.nome} emoji={avatarEmoji} cor={avatarCor} tamanho={64} />
          <View style={styles.flex1}>
            <ThemedText type="smallBold">{nome.trim() || usuarioAtual?.nome || 'Usuário'}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {usuarioAtual?.email ?? 'Modo offline'}
            </ThemedText>
            {objetivo.trim() ? (
              <ThemedText type="small" style={{ color: tema.accent, marginTop: 2 }}>
                {objetivo.trim()}
              </ThemedText>
            ) : null}
          </View>
        </View>

        <View style={styles.metricasRow}>
          <View style={[styles.metricaBox, { backgroundColor: tema.background }]}>
            <ThemedText type="smallBold">Nv {nivel}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {totalXp} XP
            </ThemedText>
          </View>
          <View style={[styles.metricaBox, { backgroundColor: tema.background }]}>
            <ThemedText type="smallBold">{sequencia} d</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Sequência
            </ThemedText>
          </View>
          <View style={[styles.metricaBox, { backgroundColor: tema.background }]}>
            <ThemedText type="smallBold">{treinos.length}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Treinos
            </ThemedText>
          </View>
          <View style={[styles.metricaBox, { backgroundColor: tema.background }]}>
            <ThemedText type="smallBold">{materias.length}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Matérias
            </ThemedText>
          </View>
        </View>
      </Cartao>

      <Cartao>
        <ThemedText type="smallBold">Personalizar avatar</ThemedText>
        <View style={styles.chipsWrap}>
          {EMOJIS_AVATAR.map((em) => {
            const ativo = avatarEmoji === em;
            return (
              <Pressable
                key={em || 'iniciais'}
                onPress={() => setAvatarEmoji(em)}
                style={[
                  styles.emojiChip,
                  {
                    backgroundColor: ativo ? tema.accentSoft : tema.background,
                    borderColor: ativo ? tema.accent : tema.border,
                  },
                ]}>
                <ThemedText type="small">{em || 'Iniciais'}</ThemedText>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.coresWrap}>
          {CORES_AVATAR.map((cor) => {
            const ativa = avatarCor === cor;
            return (
              <Pressable
                key={cor}
                onPress={() => setAvatarCor(cor)}
                style={[
                  styles.bolinhaCor,
                  {
                    backgroundColor: cor,
                    borderWidth: ativa ? 3 : 0,
                    borderColor: '#FFFFFF',
                  },
                ]}
              />
            );
          })}
        </View>
      </Cartao>

      <Cartao>
        <ThemedText type="smallBold">Dados do perfil</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Nome de exibição
        </ThemedText>
        <TextInput
          value={nome}
          onChangeText={setNome}
          placeholder="Seu nome"
          placeholderTextColor={tema.textSecondary}
          style={estiloInput}
        />

        <ThemedText type="small" themeColor="textSecondary">
          Objetivo atual
        </ThemedText>
        <TextInput
          value={objetivo}
          onChangeText={setObjetivo}
          placeholder="Ex.: Conciliar trabalho, Cálculo II e treino 4x"
          placeholderTextColor={tema.textSecondary}
          style={estiloInput}
        />

        <ThemedText type="small" themeColor="textSecondary">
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

        {erro ? (
          <ThemedText type="small" style={{ color: tema.consistencia }}>
            {erro}
          </ThemedText>
        ) : null}
        {mensagem ? (
          <ThemedText type="small" style={{ color: tema.corpo }}>
            {mensagem}
          </ThemedText>
        ) : null}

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
  cabecalhoPerfil: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  metricasRow: { flexDirection: 'row', gap: Spacing.two },
  metricaBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  emojiChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  coresWrap: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  bolinhaCor: { width: 30, height: 30, borderRadius: 15 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  bioInput: { minHeight: 74, textAlignVertical: 'top' },
});
