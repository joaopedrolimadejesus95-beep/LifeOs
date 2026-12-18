import AsyncStorage from '@react-native-async-storage/async-storage';
import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

const CHAVE_SPOTIFY_TOKEN = 'lifeos_spotify_token_v1';
const CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? '';

export const spotifyOAuthConfigurado = CLIENT_ID.length > 0;

export type SpotifyToken = {
  access_token: string;
  refresh_token?: string;
  expira_em: number;
  scope?: string;
};

export type GostoMusicalSpotify = {
  artistas: string[];
  generos: string[];
  faixasFavoritas: string[];
};

export type SpotifyPlaylistResumo = {
  id: string;
  name: string;
  uri: string;
  webUrl: string;
  tracksTotal: number;
};

function base64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function salvarToken(token: SpotifyToken | null) {
  const json = token ? JSON.stringify(token) : '';
  if (Platform.OS === 'web') {
    if (token) localStorage.setItem(CHAVE_SPOTIFY_TOKEN, json);
    else localStorage.removeItem(CHAVE_SPOTIFY_TOKEN);
    return;
  }
  if (token) await AsyncStorage.setItem(CHAVE_SPOTIFY_TOKEN, json);
  else await AsyncStorage.removeItem(CHAVE_SPOTIFY_TOKEN);
}

export async function lerTokenSpotify(): Promise<SpotifyToken | null> {
  try {
    const bruto =
      Platform.OS === 'web'
        ? localStorage.getItem(CHAVE_SPOTIFY_TOKEN)
        : await AsyncStorage.getItem(CHAVE_SPOTIFY_TOKEN);
    return bruto ? (JSON.parse(bruto) as SpotifyToken) : null;
  } catch {
    return null;
  }
}

export async function desconectarSpotify() {
  await salvarToken(null);
}

export function obterRedirectUriSpotify(): string {
  return makeRedirectUri({ scheme: 'lifeos', path: 'spotify' });
}

/** Inicia OAuth PKCE com o Spotify (não precisa de Client Secret no app) */
export async function conectarSpotifyPKCE(): Promise<SpotifyToken> {
  if (!spotifyOAuthConfigurado) {
    throw new Error('Defina EXPO_PUBLIC_SPOTIFY_CLIENT_ID no .env para conectar sua conta.');
  }

  const verifierBytes = Crypto.getRandomBytes(48);
  const codeVerifier = base64Url(verifierBytes);
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    codeVerifier,
    { encoding: Crypto.CryptoEncoding.BASE64 }
  );
  const codeChallenge = digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const redirectUri = obterRedirectUriSpotify();
  const state = base64Url(Crypto.getRandomBytes(16));
  const scopes = [
    'playlist-read-private',
    'playlist-modify-private',
    'playlist-modify-public',
    'user-top-read',
    'user-modify-playback-state',
    'user-read-playback-state',
  ].join(' ');

  const authUrl =
    `https://accounts.spotify.com/authorize?response_type=code` +
    `&client_id=${encodeURIComponent(CLIENT_ID)}` +
    `&scope=${encodeURIComponent(scopes)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${encodeURIComponent(state)}` +
    `&code_challenge_method=S256` +
    `&code_challenge=${encodeURIComponent(codeChallenge)}`;

  const res = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
  if (res.type !== 'success') throw new Error('Autorização cancelada.');

  const urlRetorno = new URL(res.url);
  const erroOAuth = urlRetorno.searchParams.get('error');
  if (erroOAuth) {
    throw new Error(
      erroOAuth === 'access_denied'
        ? 'Permissão negada no Spotify.'
        : `Spotify retornou erro: ${erroOAuth}`
    );
  }
  const stateRetorno = urlRetorno.searchParams.get('state');
  if (stateRetorno !== state) {
    throw new Error('Validação de segurança (state) do Spotify falhou. Tente conectar novamente.');
  }

  const code = urlRetorno.searchParams.get('code');
  if (!code) throw new Error('Código do Spotify não recebido.');

  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  });

  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const data = await tokenRes.json();
  if (!tokenRes.ok || !data.access_token) {
    throw new Error(data.error_description || 'Falha ao obter token do Spotify.');
  }

  const token: SpotifyToken = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expira_em: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    scope: data.scope,
  };
  await salvarToken(token);
  return token;
}

let refreshSpotifyEmCurso: Promise<string | null> | null = null;

export async function temTokenSpotifyUtilizavel(): Promise<boolean> {
  const atual = await lerTokenSpotify();
  if (!atual) return false;
  return Date.now() < atual.expira_em - 60_000 || Boolean(atual.refresh_token);
}

async function renovarTokenSpotify(atual: SpotifyToken): Promise<string | null> {
  if (!atual.refresh_token || !spotifyOAuthConfigurado) return null;
  try {
    const body = new URLSearchParams({
      client_id: CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: atual.refresh_token,
    });
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      if (res.status === 400 || res.status === 401) {
        await salvarToken(null);
      }
      return null;
    }
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (!data.access_token) {
      await salvarToken(null);
      return null;
    }
    const novo: SpotifyToken = {
      access_token: data.access_token,
      refresh_token: data.refresh_token ?? atual.refresh_token,
      expira_em: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      scope: data.scope ?? atual.scope,
    };
    await salvarToken(novo);
    return novo.access_token;
  } catch {
    return null;
  }
}

async function obterTokenValido(): Promise<string | null> {
  const atual = await lerTokenSpotify();
  if (!atual) return null;
  if (Date.now() < atual.expira_em - 60_000) return atual.access_token;
  if (refreshSpotifyEmCurso) return refreshSpotifyEmCurso;

  refreshSpotifyEmCurso = renovarTokenSpotify(atual).finally(() => {
    refreshSpotifyEmCurso = null;
  });
  return refreshSpotifyEmCurso;
}

/** Lista até 15 playlists reais da conta do usuário */
export async function listarMinhasPlaylistsSpotify(): Promise<SpotifyPlaylistResumo[]> {
  const token = await obterTokenValido();
  if (!token) throw new Error('Conta Spotify não conectada.');

  const res = await fetch('https://api.spotify.com/v1/me/playlists?limit=15', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Spotify retornou erro ${res.status}.`);
  const data = await res.json();
  return (data.items ?? []).map(
    (p: { id: string; name: string; uri: string; external_urls?: { spotify?: string }; tracks?: { total?: number } }) => ({
      id: p.id,
      name: p.name,
      uri: p.uri,
      webUrl: p.external_urls?.spotify ?? `https://open.spotify.com/playlist/${p.id}`,
      tracksTotal: p.tracks?.total ?? 0,
    })
  );
}

/** Toca uma playlist no dispositivo ativo (exige Spotify Premium) */
export async function tocarPlaylistSpotifyApi(contextUri: string): Promise<boolean> {
  const token = await obterTokenValido();
  if (!token) return false;

  const res = await fetch('https://api.spotify.com/v1/me/player/play', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ context_uri: contextUri }),
  });
  return res.ok || res.status === 204;
}

export async function controlarPlayerSpotify(acao: 'pause' | 'next'): Promise<boolean> {
  const token = await obterTokenValido();
  if (!token) return false;

  const url =
    acao === 'pause'
      ? 'https://api.spotify.com/v1/me/player/pause'
      : 'https://api.spotify.com/v1/me/player/next';
  const method = acao === 'pause' ? 'PUT' : 'POST';
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok || res.status === 204;
}

/** Lê artistas, gêneros e músicas mais ouvidas do usuário quando conectado */
export async function obterGostoMusicalSpotify(): Promise<GostoMusicalSpotify | null> {
  try {
    const token = await obterTokenValido();
    if (!token) return null;
    const [artistasRes, faixasRes] = await Promise.all([
      fetch('https://api.spotify.com/v1/me/top/artists?limit=6&time_range=medium_term', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch('https://api.spotify.com/v1/me/top/tracks?limit=5&time_range=medium_term', {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    if (!artistasRes.ok && !faixasRes.ok) return null;

    const artistasData = artistasRes.ok ? await artistasRes.json() : { items: [] };
    const faixasData = faixasRes.ok ? await faixasRes.json() : { items: [] };

    const artistas: string[] = [];
    const generosSet = new Set<string>();
    for (const a of (artistasData.items ?? []) as { name?: string; genres?: string[] }[]) {
      if (a.name) artistas.push(a.name);
      for (const g of a.genres ?? []) {
        if (generosSet.size < 8) generosSet.add(g);
      }
    }

    const faixasFavoritas: string[] = (
      (faixasData.items ?? []) as { name?: string; artists?: { name?: string }[] }[]
    )
      .filter((t) => t.name)
      .map((t) => `${t.name} - ${t.artists?.[0]?.name ?? ''}`.replace(/\s+-\s+$/, ''));

    if (artistas.length === 0 && generosSet.size === 0 && faixasFavoritas.length === 0) {
      return null;
    }

    return {
      artistas,
      generos: Array.from(generosSet),
      faixasFavoritas,
    };
  } catch {
    return null;
  }
}

export type ResultadoCriacaoPlaylist = {
  criadaNoSpotify: boolean;
  id?: string;
  nome: string;
  webUrl: string;
  uri?: string;
  faixasAdicionadas: number;
  precisaReconectar?: boolean;
  aviso?: string;
};

/**
 * Cria uma playlist real na conta Spotify do usuário, busca as faixas sugeridas e as adiciona.
 * Quando o Spotify não está conectado ou falta permissão, retorna fallback seguro sem quebrar.
 */
export async function criarPlaylistSpotifyPersonalizada(params: {
  nome: string;
  descricao?: string;
  faixas: { titulo: string; artista?: string }[];
  publica?: boolean;
}): Promise<ResultadoCriacaoPlaylist> {
  const consultaFallback = `${params.nome} ${params.faixas[0]?.artista ?? ''}`.trim();
  const webFallback = `https://open.spotify.com/search/${encodeURIComponent(consultaFallback)}`;

  try {
    const token = await obterTokenValido();
    if (!token) {
      return {
        criadaNoSpotify: false,
        nome: params.nome,
        webUrl: webFallback,
        faixasAdicionadas: 0,
        aviso: 'Spotify não conectado. Salvei as faixas sugeridas no app para você ouvir ou conectar em Integrações.',
      };
    }
    const meRes = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!meRes.ok) {
      return {
        criadaNoSpotify: false,
        nome: params.nome,
        webUrl: webFallback,
        faixasAdicionadas: 0,
        precisaReconectar: meRes.status === 401 || meRes.status === 403,
        aviso: 'Não foi possível validar sua conta Spotify. Reconecte em Integrações.',
      };
    }
    const me = (await meRes.json()) as { id?: string };
    if (!me.id) {
      return {
        criadaNoSpotify: false,
        nome: params.nome,
        webUrl: webFallback,
        faixasAdicionadas: 0,
        aviso: 'Perfil Spotify inválido.',
      };
    }

    const createRes = await fetch(
      `https://api.spotify.com/v1/users/${encodeURIComponent(me.id)}/playlists`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: params.nome.slice(0, 100),
          description: (params.descricao || 'Criada pelo LifeOs conforme sua rotina e gosto musical').slice(0, 300),
          public: Boolean(params.publica),
        }),
      }
    );

    if (createRes.status === 403 || createRes.status === 401) {
      return {
        criadaNoSpotify: false,
        nome: params.nome,
        webUrl: webFallback,
        faixasAdicionadas: 0,
        precisaReconectar: true,
        aviso: 'Reconecte sua conta Spotify em Integrações para liberar a permissão de criar playlists.',
      };
    }

    if (!createRes.ok) {
      return {
        criadaNoSpotify: false,
        nome: params.nome,
        webUrl: webFallback,
        faixasAdicionadas: 0,
        aviso: `Spotify retornou erro ${createRes.status} ao criar a playlist.`,
      };
    }

    const playlist = (await createRes.json()) as {
      id: string;
      name: string;
      uri: string;
      external_urls?: { spotify?: string };
    };

    const lote = params.faixas.slice(0, 15);
    const urisEncontradas = await Promise.all(
      lote.map(async (f) => {
        const q = [f.titulo, f.artista].filter(Boolean).join(' ').trim();
        if (!q) return null;
        try {
          const buscaRes = await fetch(
            `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=1`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (!buscaRes.ok) return null;
          const buscaData = (await buscaRes.json()) as {
            tracks?: { items?: { uri?: string }[] };
          };
          return buscaData.tracks?.items?.[0]?.uri ?? null;
        } catch {
          return null;
        }
      })
    );

    const urisUnicas = Array.from(new Set(urisEncontradas.filter((u): u is string => Boolean(u))));

    let faixasAdicionadas = 0;
    let avisoFaixas: string | undefined;
    let precisaReconectar: boolean | undefined;

    if (urisUnicas.length > 0) {
      const addRes = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlist.id)}/tracks`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ uris: urisUnicas }),
        }
      );
      if (addRes.ok) {
        faixasAdicionadas = urisUnicas.length;
      } else {
        precisaReconectar = addRes.status === 401 || addRes.status === 403;
        avisoFaixas = `A playlist foi criada vazia porque o Spotify não adicionou as faixas (erro ${addRes.status}).`;
      }
    }

    return {
      criadaNoSpotify: true,
      id: playlist.id,
      nome: playlist.name,
      uri: playlist.uri,
      webUrl: playlist.external_urls?.spotify ?? `https://open.spotify.com/playlist/${playlist.id}`,
      faixasAdicionadas,
      ...(precisaReconectar ? { precisaReconectar } : {}),
      ...(avisoFaixas ? { aviso: avisoFaixas } : {}),
    };
  } catch {
    return {
      criadaNoSpotify: false,
      nome: params.nome,
      webUrl: webFallback,
      faixasAdicionadas: 0,
      aviso: 'Sem conexão com o Spotify no momento. Faixas salvas localmente no app.',
    };
  }
}
