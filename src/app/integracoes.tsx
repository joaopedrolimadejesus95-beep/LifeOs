import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Botao, Cartao } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { importarIcalPorUrl } from '@/lib/ical';
import { abrirPlaylistSpotify } from '@/lib/spotify';
import { useRotina } from '@/stores/rotina';
import { ROTULO_MODO } from '@/types/dominio';

export default function IntegracoesScreen() {
  const tema = useTheme();
  const { integracoes, diaAtual, atualizarIntegracoes, importarEntregasIcal } = useRotina();

  const [icalUrl, setIcalUrl] = useState(integracoes.moodleIcalUrl);
  const [statusIcal, setStatusIcal] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);

  const [playEstudo, setPlayEstudo] = useState(integracoes.spotify.playlistEstudo);
  const [playTreino, setPlayTreino] = useState(integracoes.spotify.playlistTreino);
  const [statusSpotify, setStatusSpotify] = useState<string | null>(null);

  const [emailDestino, setEmailDestino] = useState(integracoes.emailResumo.destino);
  const [emailHorario, setEmailHorario] = useState(integracoes.emailResumo.horario);
  const [emailAtivo, setEmailAtivo] = useState(integracoes.emailResumo.ativo);
  const [semanalAtivo, setSemanalAtivo] = useState(integracoes.emailResumo.semanalDomingo);
  const [statusEmail, setStatusEmail] = useState<string | null>(null);

  const estiloInput = [
    styles.input,
    {
      backgroundColor: tema.background,
      color: tema.text,
      borderColor: tema.backgroundSelected,
    },
  ];

  const sincronizarIcal = async () => {
    const url = icalUrl.trim();
    atualizarIntegracoes({ moodleIcalUrl: url });
    if (!url) {
      setStatusIcal('Cole o link .ics do seu Moodle ou Google Calendar.');
      return;
    }
    setImportando(true);
    setStatusIcal(null);
    try {
      const eventos = await importarIcalPorUrl(url);
      const qtd = importarEntregasIcal(eventos);
      setStatusIcal(
        qtd > 0
          ? `✓ ${qtd} entrega(s) futura(s) importada(s) para sua rotina.`
          : 'Calendário lido, mas não havia entregas futuras novas.'
      );
    } catch (e) {
      setStatusIcal(
        e instanceof Error
          ? `${e.message} (no navegador pode haver bloqueio de CORS; no celular ou via Supabase funciona direto)`
          : 'Erro ao importar calendário.'
      );
    } finally {
      setImportando(false);
    }
  };

  const salvarSpotify = () => {
    atualizarIntegracoes({
      spotify: {
        playlistEstudo: playEstudo.trim(),
        playlistTreino: playTreino.trim(),
      },
    });
    setStatusSpotify('✓ Playlists salvas. Elas aparecem na tela de Foco.');
  };

  const salvarEmail = () => {
    atualizarIntegracoes({
      emailResumo: {
        ativo: emailAtivo,
        horario: emailHorario.trim() || '07:30',
        destino: emailDestino.trim(),
        semanalDomingo: semanalAtivo,
      },
    });
    setStatusEmail('✓ Preferências de resumo por e-mail salvas.');
  };

  const blocosHoje = diaAtual?.blocos ?? [];

  return (
    <Tela titulo="Integrações" subtitulo="Moodle, Classroom, Spotify e resumo por e-mail">
      {/* Moodle / iCal */}
      <Cartao>
        <ThemedText type="smallBold">🎓 Moodle & Calendário (.ics)</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          No Moodle, vá em Calendário → Exportar calendário → Obter URL do calendário e cole aqui:
        </ThemedText>
        <TextInput
          value={icalUrl}
          onChangeText={setIcalUrl}
          placeholder="https://moodle.../calendar/export_execute.php?..."
          placeholderTextColor={tema.textSecondary}
          autoCapitalize="none"
          style={estiloInput}
        />
        <Botao
          rotulo={importando ? 'Importando...' : 'Importar entregas agora'}
          desabilitado={importando}
          onPress={() => void sincronizarIcal()}
        />
        {statusIcal ? (
          <ThemedText type="small" themeColor="textSecondary">
            {statusIcal}
          </ThemedText>
        ) : null}
      </Cartao>

      {/* Spotify */}
      <Cartao>
        <ThemedText type="smallBold">🎵 Spotify (trilha por contexto)</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Playlist para Estudo / Entregas:
        </ThemedText>
        <TextInput
          value={playEstudo}
          onChangeText={setPlayEstudo}
          placeholder="https://open.spotify.com/playlist/..."
          placeholderTextColor={tema.textSecondary}
          autoCapitalize="none"
          style={estiloInput}
        />
        <ThemedText type="small" themeColor="textSecondary">
          Playlist para Treino:
        </ThemedText>
        <TextInput
          value={playTreino}
          onChangeText={setPlayTreino}
          placeholder="https://open.spotify.com/playlist/..."
          placeholderTextColor={tema.textSecondary}
          autoCapitalize="none"
          style={estiloInput}
        />
        <View style={styles.linha}>
          <View style={styles.flex1}>
            <Botao rotulo="Salvar playlists" onPress={salvarSpotify} />
          </View>
          <View style={styles.flex1}>
            <Botao
              rotulo="Testar estudo"
              variante="secundario"
              onPress={() =>
                void abrirPlaylistSpotify('estudo', {
                  playlistEstudo: playEstudo,
                  playlistTreino: playTreino,
                })
              }
            />
          </View>
        </View>
        {statusSpotify ? (
          <ThemedText type="small" themeColor="textSecondary">
            {statusSpotify}
          </ThemedText>
        ) : null}
      </Cartao>

      {/* E-mail diário */}
      <Cartao>
        <ThemedText type="smallBold">✉️ Resumo diário por e-mail</ThemedText>
        <TextInput
          value={emailDestino}
          onChangeText={setEmailDestino}
          placeholder="seu-email@exemplo.com"
          placeholderTextColor={tema.textSecondary}
          keyboardType="email-address"
          autoCapitalize="none"
          style={estiloInput}
        />
        <View style={styles.linha}>
          <View style={styles.flex1}>
            <ThemedText type="small" themeColor="textSecondary">
              Horário do resumo
            </ThemedText>
            <TextInput
              value={emailHorario}
              onChangeText={setEmailHorario}
              placeholder="07:30"
              placeholderTextColor={tema.textSecondary}
              style={estiloInput}
            />
          </View>
        </View>
        <View style={styles.linhaChips}>
          <Pressable
            onPress={() => setEmailAtivo((v) => !v)}
            style={[
              styles.chip,
              { backgroundColor: emailAtivo ? tema.accent : tema.backgroundSelected },
            ]}>
            <ThemedText type="small" style={emailAtivo ? { color: '#FFFFFF' } : undefined}>
              Resumo diário: {emailAtivo ? 'Ativo' : 'Pausado'}
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={() => setSemanalAtivo((v) => !v)}
            style={[
              styles.chip,
              { backgroundColor: semanalAtivo ? tema.accent : tema.backgroundSelected },
            ]}>
            <ThemedText type="small" style={semanalAtivo ? { color: '#FFFFFF' } : undefined}>
              Resumo domingo: {semanalAtivo ? 'Ativo' : 'Pausado'}
            </ThemedText>
          </Pressable>
        </View>
        <Botao rotulo="Salvar configurações de e-mail" onPress={salvarEmail} />
        {statusEmail ? (
          <ThemedText type="small" themeColor="textSecondary">
            {statusEmail}
          </ThemedText>
        ) : null}

        {/* Prévia visual do e-mail */}
        <View style={[styles.previaEmail, { backgroundColor: tema.background }]}>
          <ThemedText type="smallBold">Prévia do briefing de 15 segundos:</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Bom dia! Modo sugerido hoje: {ROTULO_MODO[diaAtual?.modo ?? 'padrao']}.
          </ThemedText>
          {blocosHoje.length > 0 ? (
            blocosHoje.map((b) => (
              <ThemedText key={b.id} type="small">
                • {b.inicio ? `${b.inicio} — ` : ''}
                {b.titulo} ({b.duracao_min} min)
              </ThemedText>
            ))
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              • Seus blocos do dia vão aparecer aqui automaticamente.
            </ThemedText>
          )}
        </View>
      </Cartao>

      <Botao rotulo="Voltar" variante="secundario" onPress={() => router.back()} />
    </Tela>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  linha: { flexDirection: 'row', gap: Spacing.two },
  flex1: { flex: 1 },
  linhaChips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderRadius: Spacing.five, paddingVertical: 6, paddingHorizontal: Spacing.three },
  previaEmail: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: 4,
    marginTop: Spacing.one,
  },
});
