import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Botao, Cartao } from '@/components/cartao';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcularSequencia } from '@/lib/evolucao';
import { importarIcalPorUrl, parsearIcal } from '@/lib/ical';
import { formatarJanelaTrabalho } from '@/lib/motor';
import { abrirPlaylistSpotify, extrairRecursoSpotify } from '@/lib/spotify';
import {
  conectarSpotifyPKCE,
  desconectarSpotify,
  lerTokenSpotify,
  listarMinhasPlaylistsSpotify,
  obterRedirectUriSpotify,
  spotifyOAuthConfigurado,
  type SpotifyPlaylistResumo,
} from '@/lib/spotifyAuth';
import { supabase, supabaseConfigurado } from '@/lib/supabase';
import { useRotina } from '@/stores/rotina';
import { ROTULO_MODO } from '@/types/dominio';

export default function IntegracoesScreen() {
  const tema = useTheme();
  const { integracoes, diaAtual, janelas, eventosXp, atualizarIntegracoes, importarEntregasIcal } =
    useRotina();

  const [abaInt, setAbaInt] = useState<'estudos' | 'spotify' | 'email'>('estudos');
  const [icalUrl, setIcalUrl] = useState(integracoes.moodleIcalUrl);
  const [icalTexto, setIcalTexto] = useState('');
  const [mostrarColarIcal, setMostrarColarIcal] = useState(false);
  const [statusIcal, setStatusIcal] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);

  const [playEstudo, setPlayEstudo] = useState(integracoes.spotify.playlistEstudo);
  const [playTreino, setPlayTreino] = useState(integracoes.spotify.playlistTreino);
  const [playTreinoLeve, setPlayTreinoLeve] = useState(integracoes.spotify.playlistTreinoLeve ?? '');
  const [spotifyConectado, setSpotifyConectado] = useState(false);
  const [minhasPlaylists, setMinhasPlaylists] = useState<SpotifyPlaylistResumo[]>([]);
  const [statusSpotify, setStatusSpotify] = useState<string | null>(null);

  useEffect(() => {
    void lerTokenSpotify().then((t) => setSpotifyConectado(Boolean(t)));
  }, []);

  const [emailDestino, setEmailDestino] = useState(integracoes.emailResumo.destino);
  const [emailHorario, setEmailHorario] = useState(integracoes.emailResumo.horario);
  const [emailAtivo, setEmailAtivo] = useState(integracoes.emailResumo.ativo);
  const [semanalAtivo, setSemanalAtivo] = useState(integracoes.emailResumo.semanalDomingo);
  const [statusEmail, setStatusEmail] = useState<string | null>(null);
  const [enviandoEmail, setEnviandoEmail] = useState(false);

  const estiloInput = [
    styles.input,
    {
      backgroundColor: tema.background,
      color: tema.text,
      borderColor: tema.border,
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
          ? `${e.message} Se sua faculdade exigir login nesse link, use a opção "Colar texto .ics" abaixo.`
          : 'Não foi possível importar pelo link. Tente colar o conteúdo .ics abaixo.'
      );
    } finally {
      setImportando(false);
    }
  };

  const importarTextoColado = () => {
    const bruto = icalTexto.trim();
    if (!bruto.includes('BEGIN:VEVENT')) {
      setStatusIcal('Cole um arquivo .ics válido (ele precisa conter eventos BEGIN:VEVENT).');
      return;
    }
    const eventos = parsearIcal(bruto);
    const qtd = importarEntregasIcal(eventos);
    setStatusIcal(
      qtd > 0
        ? `✓ ${qtd} entrega(s) futura(s) importada(s) do texto colado.`
        : 'Calendário lido, mas não havia entregas futuras novas.'
    );
    setIcalTexto('');
    setMostrarColarIcal(false);
  };

  const salvarSpotify = () => {
    const campos = [
      { nome: 'Estudo', val: playEstudo },
      { nome: 'Treino', val: playTreino },
      ...(playTreinoLeve.trim() ? [{ nome: 'Treino Leve', val: playTreinoLeve }] : []),
    ];
    for (const c of campos) {
      if (c.val.trim() && !extrairRecursoSpotify(c.val)) {
        setStatusSpotify(`Link inválido em "${c.nome}". Cole um link ou URI do Spotify.`);
        return;
      }
    }
    atualizarIntegracoes({
      spotify: {
        playlistEstudo: playEstudo.trim(),
        playlistTreino: playTreino.trim(),
        playlistTreinoLeve: playTreinoLeve.trim(),
      },
    });
    setStatusSpotify('✓ Playlists salvas. Elas abrem direto da tela de Foco.');
  };

  const conectarContaSpotify = async () => {
    setStatusSpotify(null);
    try {
      await conectarSpotifyPKCE();
      setSpotifyConectado(true);
      const listas = await listarMinhasPlaylistsSpotify();
      setMinhasPlaylists(listas);
      setStatusSpotify(`✓ Conta conectada! ${listas.length} playlist(s) carregadas.`);
    } catch (e) {
      setStatusSpotify(e instanceof Error ? e.message : 'Falha ao conectar ao Spotify.');
    }
  };

  const carregarPlaylistsConta = async () => {
    try {
      const listas = await listarMinhasPlaylistsSpotify();
      setMinhasPlaylists(listas);
    } catch (e) {
      setStatusSpotify(e instanceof Error ? e.message : 'Não foi possível listar playlists.');
    }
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

  const enviarEmailTeste = async () => {
    const para = emailDestino.trim();
    if (!para || !para.includes('@')) {
      setStatusEmail('Informe um endereço de e-mail válido antes de testar.');
      return;
    }
    if (!supabaseConfigurado) {
      setStatusEmail(
        'Modo offline ativo: o envio real acontece após conectar sua conta na nuvem. Veja a prévia abaixo.'
      );
      return;
    }

    setEnviandoEmail(true);
    setStatusEmail(null);
    try {
      const { data: sessao } = await supabase.auth.getSession();
      if (!sessao.session) {
        setStatusEmail('Entre com sua conta Google para disparar o e-mail de teste.');
        return;
      }
      const janelaHoje = janelas.find((j) => j.dia_semana === new Date().getDay());
      const { error } = await supabase.functions.invoke('enviar-resumo-email', {
        body: {
          para,
          tipo: 'diario',
          modo: ROTULO_MODO[diaAtual?.modo ?? 'padrao'],
          trabalhoResumo: formatarJanelaTrabalho(janelaHoje),
          blocos: (diaAtual?.blocos ?? []).map((b) => ({
            titulo: b.titulo,
            inicio: b.inicio,
            duracao_min: b.duracao_min,
          })),
          sequenciaDias: calcularSequencia(eventosXp ?? [], diaAtual?.data ?? ''),
        },
      });
      if (error) throw error;
      setStatusEmail(`✓ E-mail de teste enviado para ${para}.`);
    } catch {
      setStatusEmail(
        'Não foi possível disparar agora. Verifique se o serviço de e-mail na nuvem já foi publicado.'
      );
    } finally {
      setEnviandoEmail(false);
    }
  };

  const blocosHoje = diaAtual?.blocos ?? [];

  return (
    <Tela
      titulo="Integrações"
      subtitulo="Moodle, Classroom, Spotify e e-mail"
      acaoDireita={
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="close" size={24} color={tema.textSecondary} />
        </Pressable>
      }>
      <View
        style={[
          styles.segmentos,
          { backgroundColor: tema.backgroundElement, borderColor: tema.border },
        ]}>
        {(
          [
            { id: 'estudos', rotulo: 'Estudos' },
            { id: 'spotify', rotulo: 'Spotify' },
            { id: 'email', rotulo: 'E-mail' },
          ] as const
        ).map((item) => {
          const ativo = abaInt === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setAbaInt(item.id)}
              style={[styles.segItem, ativo && { backgroundColor: tema.accentSoft }]}>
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

      {/* Moodle & Classroom */}
      {abaInt === 'estudos' ? (
        <Cartao corBordaLateral={tema.foco}>
        <ThemedText type="smallBold">🎓 Moodle & Google Classroom (.ics)</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          • Moodle: Calendário → Exportar calendário → Obter URL.{'\n'}• Classroom: abra no Google Agenda → Configurações da agenda da turma → Endereço secreto em iCal (ou baixe o arquivo .ics).
        </ThemedText>
        <TextInput
          value={icalUrl}
          onChangeText={setIcalUrl}
          placeholder="https://moodle.../calendar/export_execute.php?..."
          placeholderTextColor={tema.textSecondary}
          autoCapitalize="none"
          style={estiloInput}
        />
        <View style={styles.linha}>
          <View style={styles.flex1}>
            <Botao
              rotulo={importando ? 'Importando...' : 'Importar por link'}
              desabilitado={importando}
              onPress={() => void sincronizarIcal()}
            />
          </View>
          <View style={styles.flex1}>
            <Botao
              rotulo={mostrarColarIcal ? 'Fechar' : 'Colar texto .ics'}
              variante="secundario"
              onPress={() => setMostrarColarIcal((v) => !v)}
            />
          </View>
        </View>
        {mostrarColarIcal ? (
          <View style={{ gap: Spacing.two }}>
            <TextInput
              value={icalTexto}
              onChangeText={setIcalTexto}
              placeholder="Cole aqui o conteúdo do arquivo .ics..."
              placeholderTextColor={tema.textSecondary}
              multiline
              style={[estiloInput, { minHeight: 90, textAlignVertical: 'top' }]}
            />
            <Botao rotulo="Importar texto colado" onPress={importarTextoColado} />
          </View>
        ) : null}
        {statusIcal ? (
          <ThemedText type="small" themeColor="textSecondary">
            {statusIcal}
          </ThemedText>
        ) : null}
      </Cartao>
      ) : null}

      {/* Spotify */}
      {abaInt === 'spotify' ? (
        <Cartao corBordaLateral={tema.corpo}>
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
          Playlist para Treino Completo:
        </ThemedText>
        <TextInput
          value={playTreino}
          onChangeText={setPlayTreino}
          placeholder="https://open.spotify.com/playlist/..."
          placeholderTextColor={tema.textSecondary}
          autoCapitalize="none"
          style={estiloInput}
        />
        <ThemedText type="small" themeColor="textSecondary">
          Playlist para Treino Leve (Modo Reduzido / Sobrevivência):
        </ThemedText>
        <TextInput
          value={playTreinoLeve}
          onChangeText={setPlayTreinoLeve}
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
                  playlistTreinoLeve: playTreinoLeve,
                })
              }
            />
          </View>
        </View>
        <Botao
          rotulo="Testar treino"
          variante="secundario"
          onPress={() =>
            void abrirPlaylistSpotify('treino', {
              playlistEstudo: playEstudo,
              playlistTreino: playTreino,
              playlistTreinoLeve: playTreinoLeve,
            })
          }
        />
        {spotifyOAuthConfigurado ? (
          <View style={styles.linha}>
            <View style={styles.flex1}>
              <Botao
                rotulo={spotifyConectado ? 'Escolher das minhas playlists' : 'Conectar conta Spotify'}
                variante="secundario"
                onPress={() =>
                  void (spotifyConectado ? carregarPlaylistsConta() : conectarContaSpotify())
                }
              />
            </View>
            {spotifyConectado ? (
              <Pressable
                onPress={() => {
                  void desconectarSpotify();
                  setSpotifyConectado(false);
                  setMinhasPlaylists([]);
                }}
                style={[styles.chip, { backgroundColor: tema.backgroundSelected, justifyContent: 'center' }]}>
                <ThemedText type="small">Desconectar</ThemedText>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={[styles.previaEmail, { backgroundColor: tema.background }]}>
            <ThemedText type="smallBold">Conectar sua conta Spotify (opcional)</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Para o LifeOs ler seu gosto musical e criar playlists reais na sua conta:{'\n'}
              1. Crie um app em developer.spotify.com/dashboard{'\n'}
              2. Adicione esta Redirect URI: {obterRedirectUriSpotify()} (e lifeos://spotify no celular){'\n'}
              3. Cole o Client ID em EXPO_PUBLIC_SPOTIFY_CLIENT_ID no arquivo .env e reinicie o Expo.
            </ThemedText>
          </View>
        )}
        {minhasPlaylists.length > 0 ? (
          <View style={{ gap: Spacing.one }}>
            <ThemedText type="smallBold">Suas playlists (toque para definir):</ThemedText>
            {minhasPlaylists.map((pl) => (
              <View key={pl.id} style={[styles.previaEmail, { backgroundColor: tema.background }]}>
                <ThemedText type="smallBold">
                  {pl.name} ({pl.tracksTotal} faixas)
                </ThemedText>
                <View style={styles.linhaChips}>
                  <Pressable
                    onPress={() => setPlayEstudo(pl.webUrl)}
                    style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                    <ThemedText type="small">Usar em Estudo</ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => setPlayTreino(pl.webUrl)}
                    style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                    <ThemedText type="small">Usar em Treino</ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => setPlayTreinoLeve(pl.webUrl)}
                    style={[styles.chip, { backgroundColor: tema.backgroundSelected }]}>
                    <ThemedText type="small">Treino Leve</ThemedText>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {statusSpotify ? (
          <ThemedText type="small" themeColor="textSecondary">
            {statusSpotify}
          </ThemedText>
        ) : null}
      </Cartao>
      ) : null}

      {/* E-mail diário */}
      {abaInt === 'email' ? (
        <Cartao corBordaLateral={tema.accent}>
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
        <View style={styles.linha}>
          <View style={styles.flex1}>
            <Botao rotulo="Salvar configurações" onPress={salvarEmail} />
          </View>
          <View style={styles.flex1}>
            <Botao
              rotulo={enviandoEmail ? 'Enviando...' : 'Enviar teste'}
              variante="secundario"
              desabilitado={enviandoEmail}
              onPress={() => void enviarEmailTeste()}
            />
          </View>
        </View>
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
      ) : null}
    </Tela>
  );
}

const styles = StyleSheet.create({
  segmentos: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  segTexto: { fontSize: 13 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 11,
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
