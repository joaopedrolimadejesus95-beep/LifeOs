import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Share, StyleSheet, Switch, View } from 'react-native';

import { AvatarPerfil } from '@/components/avatar-perfil';
import { Cartao, GrupoLista, LinhaGrupo, SegmentedControl, StatusBanner } from '@/components/cartao';
import { ModalLgpd } from '@/components/modal-lgpd';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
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
import { type ModoTemaPreferencia, usePreferenciaTema } from '@/stores/tema';

const OPCOES_TEMA: readonly { id: ModoTemaPreferencia; rotulo: string }[] = [
  { id: 'escuro', rotulo: 'Escuro' },
  { id: 'claro', rotulo: 'Claro' },
  { id: 'sistema', rotulo: 'Auto' },
];

export default function ConfiguracoesScreen() {
  const tema = useTheme();
  const { usuarioAtual, sair } = useAuth();
  const { janelas, treinos, materias, integracoes, limparTudo } = useRotina();
  const modoTema = usePreferenciaTema((s) => s.modo);
  const definirModoTema = usePreferenciaTema((s) => s.definirModo);

  const [consentimento, setConsentimento] = useState<ConsentimentoLgpd | null>(null);
  const [spotifyConectado, setSpotifyConectado] = useState(false);
  const [modalLgpdAberto, setModalLgpdAberto] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; tipo: 'sucesso' | 'erro' | 'info' } | null>(
    null
  );

  useFocusEffect(
    useCallback(() => {
      void lerConsentimentoLgpd().then(setConsentimento);
      void lerTokenSpotify().then((t) => setSpotifyConectado(Boolean(t)));
    }, [])
  );

  const autorizouIa = consentimento?.autorizouIa ?? true;

  const alternarIa = async (valor: boolean) => {
    const proximo = await atualizarAutorizacaoIaLgpd(valor);
    setConsentimento(proximo);
    setFeedback({
      tipo: 'sucesso',
      msg: proximo.autorizouIa
        ? 'Assistente Gemini IA autorizado.'
        : 'IA pausada: o chat usará apenas modo local.',
    });
  };

  const testarNotificacao = async () => {
    const janelaBase = janelas.find((j) => j.dia_semana === new Date().getDay()) ?? janelas[0];
    const ok = await agendarRitualFimExpediente(janelaBase?.fim ?? '18:00');
    setFeedback(
      ok
        ? {
            tipo: 'sucesso',
            msg: `Lembrete de fim de expediente agendado (${janelaBase?.fim ?? '18:00'}).`,
          }
        : {
            tipo: 'erro',
            msg: 'Permissão de notificação indisponível neste navegador ou aparelho.',
          }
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
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFeedback({ tipo: 'sucesso', msg: 'Arquivo JSON exportado com todos os seus dados.' });
      return;
    }

    try {
      await Share.share({ title: 'Meus dados LifeOs (LGPD)', message: json });
      setFeedback({ tipo: 'sucesso', msg: 'Exportação dos seus dados aberta para compartilhar.' });
    } catch {
      setFeedback({ tipo: 'erro', msg: 'Não foi possível exportar os dados agora.' });
    }
  };

  const confirmarSair = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Deseja sair da sua conta agora?')) void sair();
      return;
    }
    Alert.alert('Sair da conta', 'Você poderá entrar novamente quando quiser.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => void sair() },
    ]);
  };

  const confirmarLimparRotina = () => {
    if (Platform.OS === 'web') {
      if (window.confirm('Apagar horários, treinos, matérias e progresso da rotina?')) {
        limparTudo();
        setFeedback({ tipo: 'sucesso', msg: 'Dados da rotina limpos.' });
      }
      return;
    }
    Alert.alert(
      'Limpar rotina',
      'Isso apaga seus horários, treinos, matérias e entregas salvos.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpar',
          style: 'destructive',
          onPress: () => {
            limparTudo();
            setFeedback({ tipo: 'sucesso', msg: 'Dados da rotina limpos.' });
          },
        },
      ]
    );
  };

  const confirmarRevogarESair = () => {
    const executar = async () => {
      limparTudo(false);
      await revogarConsentimentoLgpd();
      await sair();
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Revogar consentimento LGPD, apagar os dados da rotina e sair?')) {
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
        : 'Visitante';

  return (
    <Tela titulo="Ajustes" subtitulo="Perfil, integrações e privacidade">
      {/* Cartão compacto do Perfil */}
      <Cartao>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Editar meu perfil"
          onPress={() => router.push('/perfil')}
          style={styles.perfilLinha}>
          <AvatarPerfil
            nome={usuarioAtual?.nome}
            foto={usuarioAtual?.avatarFoto}
            emoji={usuarioAtual?.avatarEmoji}
            cor={usuarioAtual?.avatarCor}
            tamanho={46}
          />
          <View style={styles.flex1}>
            <ThemedText type="smallBold" numberOfLines={1}>
              {usuarioAtual?.nome ?? 'Usuário LifeOs'}
            </ThemedText>
            <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
              {usuarioAtual?.objetivo || usuarioAtual?.email || 'Toque para editar perfil'}
            </ThemedText>
          </View>
          <View style={[styles.selo, { backgroundColor: tema.accentSoft }]}>
            <ThemedText style={[styles.seloTexto, { color: tema.accentText }]}>
              {rotuloProvedor}
            </ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={16} color={tema.textSecondary} />
        </Pressable>
      </Cartao>

      <Cartao>
        <View style={styles.temaCabecalho}>
          <Ionicons
            name={modoTema === 'claro' ? 'sunny-outline' : 'moon-outline'}
            size={18}
            color={tema.accentText}
          />
          <ThemedText type="smallBold" style={styles.flex1}>
            Aparência
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {modoTema === 'claro' ? 'Modo claro' : modoTema === 'escuro' ? 'Modo escuro' : 'Automático'}
          </ThemedText>
        </View>
        <SegmentedControl opcoes={OPCOES_TEMA} valor={modoTema} aoMudar={definirModoTema} />
      </Cartao>

      <GrupoLista titulo="Conta e nuvem">
        <LinhaGrupo
          icone={supabaseConfigurado ? 'cloud-done-outline' : 'phone-portrait-outline'}
          corIcone={supabaseConfigurado ? tema.corpo : tema.textSecondary}
          titulo="Sincronização"
          valorDireita={supabaseConfigurado ? 'Nuvem ativa' : 'Local'}
        />
        <LinhaGrupo
          icone="log-out-outline"
          titulo={usuarioAtual?.provedor === 'demo' ? 'Sair do modo visitante' : 'Sair da conta'}
          onPress={confirmarSair}
          semDivisor
        />
      </GrupoLista>

      <GrupoLista titulo="Integrações e lembretes">
        <LinhaGrupo
          icone="musical-notes-outline"
          titulo="Moodle, Classroom, Spotify e E-mail"
          subtitulo={
            spotifyConectado
              ? 'Spotify conectado'
              : integracoes.moodleIcalUrl || integracoes.classroomIcalUrl
                ? 'Moodle / Classroom configurado'
                : 'Configurar integrações'
          }
          onPress={() => router.push('/integracoes')}
        />
        <LinhaGrupo
          icone="notifications-outline"
          titulo="Lembrete de fim de expediente"
          valorDireita={janelas[0]?.fim ?? '18:00'}
          onPress={() => void testarNotificacao()}
          semDivisor
        />
      </GrupoLista>

      <GrupoLista titulo="Rotina">
        <LinhaGrupo
          icone="list-outline"
          titulo="Refazer cadastro inicial"
          valorDireita={`${treinos.length}T · ${materias.length}M`}
          onPress={() => router.push('/cadastro-inicial')}
        />
        <LinhaGrupo
          icone="trash-outline"
          titulo="Limpar dados da rotina"
          destrutivo
          onPress={confirmarLimparRotina}
          semDivisor
        />
      </GrupoLista>

      <GrupoLista titulo="Privacidade e LGPD">
        <LinhaGrupo
          icone="sparkles-outline"
          titulo="Assistente Gemini IA"
          subtitulo={autorizouIa ? 'Contexto autorizado' : 'Somente modo local'}
          direita={
            <Switch
              value={autorizouIa}
              onValueChange={(v) => void alternarIa(v)}
              trackColor={{ false: tema.backgroundSelected, true: tema.accent }}
              thumbColor={tema.onAccent}
            />
          }
        />
        <LinhaGrupo
          icone="document-text-outline"
          titulo="Termos de Uso e Política LGPD"
          valorDireita={consentimento?.aceito ? consentimento.versao : 'Pendente'}
          onPress={() => setModalLgpdAberto(true)}
        />
        <LinhaGrupo
          icone="download-outline"
          titulo="Exportar meus dados (JSON)"
          onPress={() => void exportarDados()}
        />
        <LinhaGrupo
          icone="shield-outline"
          titulo="Revogar consentimento e sair"
          destrutivo
          onPress={confirmarRevogarESair}
          semDivisor
        />
      </GrupoLista>

      {feedback ? <StatusBanner tipo={feedback.tipo} mensagem={feedback.msg} /> : null}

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
                  setFeedback({ tipo: 'sucesso', msg: 'Consentimento LGPD registrado.' });
                });
              }
        }
      />
    </Tela>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  perfilLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 48,
  },
  selo: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radius.pill },
  seloTexto: { fontSize: 12, fontWeight: '600' },
  temaCabecalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
