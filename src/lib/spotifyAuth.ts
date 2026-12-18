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

  const redirectUri = makeRedirectUri({ scheme: 'lifeos', path: 'spotify' });
  const scopes = [
    'playlist-read-private',
    'user-modify-playback-state',
    'user-read-playback-state',
  ].join(' ');

  const authUrl =
    `https://accounts.spotify.com/authorize?response_type=code` +
    `&client_id=${encodeURIComponent(CLIENT_ID)}` +
    `&scope=${encodeURIComponent(scopes)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&code_challenge_method=S256` +
    `&code_challenge=${encodeURIComponent(codeChallenge)}`;

  const res = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
  if (res.type !== 'success') throw new Error('Autorização cancelada.');

  const code = new URL(res.url).searchParams.get('code');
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
  };
  await salvarToken(token);
  return token;
}

async function obterTokenValido(): Promise<string | null> {
  const atual = await lerTokenSpotify();
  if (!atual) return null;
  if (Date.now() < atual.expira_em - 60_000) return atual.access_token;

  if (!atual.refresh_token || !spotifyOAuthConfigurado) return null;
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
  if (!res.ok) return null;
  const data = await res.json();
  const novo: SpotifyToken = {
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? atual.refresh_token,
    expira_em: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  await salvarToken(novo);
  return novo.access_token;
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
