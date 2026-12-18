import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Botao, Cartao } from '@/components/cartao';
import { ModalLgpd } from '@/components/modal-lgpd';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  atualizarAutorizacaoIaLgpd,
  lerConsentimentoLgpd,
  montarExportacaoDadosLgpd,
  revogarConsentimentoLgpd,
  salvarConsentimentoLgpd,
  type ConsentimentoLgpd,
} from '@/lib/lgpd';
import { agendarRitualFimExpediente } from '@/lib/notificacoes';
import { lerTokenSpotify } from '@/lib/spotifyAuth';
import { supabaseConfigurado } from '@/lib/supabase';
import { useAuth } from '@/stores/auth';
import { useRotina } from '@/stores/rotina';

export default function ConfiguracoesScreen() {
  const tema = useTheme();
  const { usuarioAtual, sair } = useAuth();
  const { janelas, treinos, materias, entregas, preferencias, integracoes, limparTudo } =
    useRotina();

  const [consentimento, setConsentimento] = useState<ConsentimentoLgpd | null>(null);
  const [spotifyConectado, setSpotifyConectado] = useState(false);
  const [modalLgpdAberto, setModalLgpdAberto] = useState(false);
  const [statusAcao, setStatusAcao] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void lerConsentimentoLgpd().then(setConsentimento);
      void lerTokenSpotify().then((t) => setSpotifyConectado(Boolean(t)));
    }, [])
  );

  const autorizouIa = consentimento?.autorizouIa ?? true;

  const alternarIa = async () => {
    const proximo = await atualizarAutorizacaoIaLgpd(!autorizouIa);
    setConsentimento(proximo);
    setStatusAcao(
      proximo.autorizouIa
        ? '✓ Assistente Gemini IA autorizado.'
        : '✓ Assistente IA pausado: o chat usará apenas modo local.'
    );
  };

  const testarNotificacao = async () => {
    const janelaBase = janelas.find((j) => j.dia_semana === new Date().getDay()) ?? janelas[0];
    const ok = await agendarRitualFimExpediente(janelaBase?.fim ?? '18:00');
    setStatusAcao(
      ok
        ? `✓ Lembrete de fim de expediente agendado (${janelaBase?.fim ?? '18:00'}).`
        : 'Permissão de notificação indisponível neste navegador/aparelho.'
    );
  };

  const exportarDados = async () => {
    const estado = useRotina.getState();
    const json = montarExportacaoDadosLgpd({
      usuario: usuarioAtual
        ? {
            id: usuarioAtual.id,
            nome: usuarioAtual.nome,
            email: usuarioAtual.email,
            provedor: usuarioAtual.provedor,
          }
        : null,
      consentimento,
      rotina: {
        janelas: estado.janelas,
        treinos: estado.treinos,
        materias: estado.materias,
        entregas: estado.entregas,
        preferencias: estado.preferencias,
        eventosXp: estado.eventosXp,
        integracoes: estado.integracoes,
        playlistsGeradas: estado.playlistsGeradas ?? [],
      },
    });

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lifeos-dados-lgpd-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusAcao('✓ Arquivo JSON exportado com todos os seus dados.');
      return;
    }

    await Share.share({
      title: 'Meus dados LifeOs (LGPD)',
      message: json,
    });
  };

  const confirmarLimparRotina = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Apagar horários, treinos, matérias e progresso da rotina?')) {
        limparTudo();
        setStatusAcao('✓ Dados da rotina limpos.');
      }
      return;
    }
    Alert.alert(
      'Limpar rotina',
      'Isso apaga seus horários, treinos, matérias e entregas salvos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Limpar', style: 'destructive', onPress: limparTudo },
      ]
    );
  };

  const confirmarRevogarESair = () => {
    const executar = async () => {
      limparTudo();
      await revogarConsentimentoLgpd();
      await sair();
    };
    if (Platform.OS === 'web') {
      if (
        window.confirm(
          'Revogar consentimento LGPD, apagar os dados da rotina e sair da conta?'
        )
      ) {
        void executar();
      }
      return;
    }
    Alert.alert(
      'Revogar LGPD e sair',
      'Isso apaga os dados locais, revoga o consentimento e encerra sua sessão.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Confirmar', style: 'destructive', onPress: () => void executar() },
      ]
    );
  };

  const rotuloProvedor =
    usuarioAtual?.provedor === 'google'
      ? 'Google'
      : usuarioAtual?.provedor === 'email'
        ? 'E-mail'
        : 'Visitante (offline)';

  return (
    <Tela titulo="Configurações" subtitulo="Conta, integrações, rotina e privacidade">
      {statusAcao ? (
        <Cartao corBordaLateral={tema.corpo}>
          <ThemedText type="small">{statusAcao}</ThemedText>
        </Cartao>
      ) : null}

      {/* Perfil, Conta e Nuvem */}
      <Cartao corBordaLateral={usuarioAtual?.avatarCor || tema.accent}>
        <Pressable onPress={() => router.push('/perfil')} style={styles.linhaTopo}>
          <AvatarPerfil
            nome={usuarioAtual?.nome}
            emoji={usuarioAtual?.avatarEmoji}
            cor={usuarioAtual?.avatarCor}
            tamanho={46}
          />
          <View style={styles.flex1}>
            <ThemedText type="smallBold">{usuarioAtual?.nome ?? 'Usuário LifeOs'}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {usuarioAtual?.objetivo || usuarioAtual?.email || 'Toque para editar seu perfil'}
            </ThemedText>
          </View>
          <View style={[styles.selo, { backgroundColor: tema.accentSoft }]}>
            <ThemedText style={[styles.seloTexto, { color: tema.accent }]}>
              {rotuloProvedor}
            </ThemedText>
          </View>
        </Pressable>

        <Botao
          icone="person-outline"
          rotulo="Editar perfil e objetivo"
          onPress={() => router.push('/perfil')}
        />

        <View style={styles.linhaInfo}>
          <Ionicons
            name={supabaseConfigurado ? 'cloud-done-outline' : 'phone-portrait-outline'}
            size={16}
            color={supabaseConfigurado ? tema.corpo : tema.textSecondary}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {supabaseConfigurado
              ? 'Sincronização em nuvem (Supabase) ativa'
              : 'Armazenamento local neste dispositivo'}
          </ThemedText>
        </View>

        <Botao
          icone="log-out-outline"
          rotulo={usuarioAtual?.provedor === 'demo' ? 'Sair do modo visitante' : 'Sair da conta'}
          variante="secundario"
          onPress={() => void sair()}
        />
      </Cartao>

      {/* Integrações e Lembretes */}
      <Cartao>
        <ThemedText type="smallBold">Integrações e lembretes</ThemedText>
        <View style={styles.resumoLista}>
          <ThemedText type="small" themeColor="textSecondary">
            • Spotify: {spotifyConectado ? 'Conta conectada' : 'Por link padrão / desconectado'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            • Moodle / Classroom:{' '}
            {integracoes.moodleIcalUrl ? 'Calendário .ics salvo' : 'Não configurado'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            • Resumo por e-mail:{' '}
            {integracoes.emailResumo.ativo
              ? `Ativo (${integracoes.emailResumo.horario})`
              : 'Desativado'}
          </ThemedText>
        </View>

        <Botao
          icone="sync-outline"
          rotulo="Gerenciar Spotify, Moodle e E-mail"
          onPress={() => router.push('/integracoes')}
        />
        <Botao
          icone="notifications-outline"
          rotulo="Ativar lembrete de fim de expediente"
          variante="secundario"
          onPress={() => void testarNotificacao()}
        />
      </Cartao>

      {/* Rotina e Cadastro Inicial */}
      <Cartao>
        <ThemedText type="smallBold">Rotina e cadastro inicial</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {janelas.length} dia(s) de trabalho · {treinos.length} treino(s) · {materias.length}{' '}
          matéria(s) · {entregas.length} entrega(s) · {preferencias.length} preferência(s)
        </ThemedText>
        <Botao
          icone="list-outline"
          rotulo="Refazer cadastro inicial"
          variante="secundario"
          onPress={() => router.push('/cadastro-inicial')}
        />
        <Botao
          icone="trash-outline"
          rotulo="Limpar dados da rotina"
          variante="ghost"
          onPress={confirmarLimparRotina}
        />
      </Cartao>

      {/* Privacidade e LGPD */}
      <Cartao corBordaLateral={tema.foco}>
        <ThemedText type="smallBold">Privacidade e LGPD (Lei nº 13.709/2018)</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {consentimento?.aceito
            ? `Termos aceitos em ${new Date(consentimento.aceitoEm).toLocaleDateString('pt-BR')} · versão ${consentimento.versao}`
            : 'Consentimento ainda não registrado neste aparelho.'}
        </ThemedText>

        <Pressable onPress={() => void alternarIa()} style={styles.linhaToggle}>
          <View style={styles.flex1}>
            <ThemedText type="smallBold">Autorizar assistente Gemini IA</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {autorizouIa
                ? 'Envia seu contexto ao Gemini para responder dúvidas e criar playlists.'
                : 'Desligado: o chat funciona apenas com interpretação local offline.'}
            </ThemedText>
          </View>
          <Ionicons
            name={autorizouIa ? 'toggle' : 'toggle-outline'}
            size={34}
            color={autorizouIa ? tema.corpo : tema.textSecondary}
          />
        </Pressable>

        <Botao
          icone="document-text-outline"
          rotulo="Ver Termos de Uso e Política LGPD"
          variante="secundario"
          onPress={() => setModalLgpdAberto(true)}
        />
        <Botao
          icone="download-outline"
          rotulo="Exportar meus dados (JSON)"
          variante="secundario"
          onPress={() => void exportarDados()}
        />
        <Botao
          icone="shield-outline"
          rotulo="Revogar consentimento e sair"
          variante="ghost"
          onPress={confirmarRevogarESair}
        />
      </Cartao>

      <ModalLgpd
        visivel={modalLgpdAberto}
        aoFechar={() => setModalLgpdAberto(false)}
        aoAceitar={
          consentimento?.aceito
            ? undefined
            : () => {
                void salvarConsentimentoLgpd(autorizouIa).then((c) => {
                  setConsentimento(c);
                  setModalLgpdAberto(false);
                  setStatusAcao('✓ Consentimento LGPD registrado.');
                });
              }
        }
      />
    </Tela>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  linhaTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  linhaInfo: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  selo: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  seloTexto: { fontSize: 12, fontWeight: '600' },
  resumoLista: { gap: 4 },
  linhaToggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 4 },
});
