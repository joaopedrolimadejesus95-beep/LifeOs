import { Linking, Platform } from 'react-native';

import type { TipoBloco, VersaoBloco } from '@/types/dominio';

export type AtividadePlaylist = 'estudo' | 'treino' | 'treino_leve';

export type FaixaSugerida = {
  titulo: string;
  artista: string;
  buscaUrl: string;
};

export type PlaylistGerada = {
  id: string;
  nome: string;
  atividade: AtividadePlaylist;
  estilo: string;
  descricao: string;
  webUrl: string;
  uri?: string;
  criadaNoSpotify: boolean;
  faixas: FaixaSugerida[];
  criadaEm: string;
};

export type ConfigSpotify = {
  playlistEstudo: string;
  playlistTreino: string;
  playlistTreinoLeve?: string;
};

export type RecursoSpotify = {
  tipo: 'playlist' | 'album' | 'show' | 'track';
  id: string;
  uri: string;
  webUrl: string;
};

export const SPOTIFY_PADRAO: ConfigSpotify = {
  playlistEstudo: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn', // Lo-Fi Beats
  playlistTreino: 'https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP', // Beast Mode
  playlistTreinoLeve: 'https://open.spotify.com/playlist/37i9dQZF1DX4WYpdgoIcn6', // Chill / Mobilidade
};

/**
 * Extrai tipo e ID de URLs (open.spotify.com/playlist/ID?si=...) ou URIs (spotify:playlist:ID).
 * Retorna null se não for um link/URI válido do Spotify.
 */
export function extrairRecursoSpotify(valor: string): RecursoSpotify | null {
  const limpo = valor.trim();
  if (!limpo) return null;

  const matchUri = limpo.match(/^spotify:(playlist|album|show|track):([a-zA-Z0-9]+)$/);
  if (matchUri) {
    const [, tipo, id] = matchUri as [string, RecursoSpotify['tipo'], string];
    return {
      tipo,
      id,
      uri: `spotify:${tipo}:${id}`,
      webUrl: `https://open.spotify.com/${tipo}/${id}`,
    };
  }

  const matchUrl = limpo.match(
    /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|show|track)\/([a-zA-Z0-9]+)/i
  );
  if (matchUrl) {
    const tipo = matchUrl[1].toLowerCase() as RecursoSpotify['tipo'];
    const id = matchUrl[2];
    return {
      tipo,
      id,
      uri: `spotify:${tipo}:${id}`,
      webUrl: `https://open.spotify.com/${tipo}/${id}`,
    };
  }

  return null;
}

export function normalizarLinkSpotify(valor: string): string {
  return extrairRecursoSpotify(valor)?.webUrl ?? valor.trim();
}

export function urlBuscaSpotify(consulta: string): string {
  return `https://open.spotify.com/search/${encodeURIComponent(consulta.trim())}`;
}

export async function abrirUrlSpotify(urlOuUri: string): Promise<boolean> {
  const recurso = extrairRecursoSpotify(urlOuUri);
  if (recurso && Platform.OS !== 'web') {
    try {
      const podeNativo = await Linking.canOpenURL(recurso.uri);
      if (podeNativo) {
        await Linking.openURL(recurso.uri);
        return true;
      }
    } catch {
      // Cai para URL web abaixo
    }
  }

  try {
    await Linking.openURL(recurso?.webUrl ?? urlOuUri);
    return true;
  } catch {
    return false;
  }
}

export function playlistParaBloco(
  tipo: TipoBloco,
  config: ConfigSpotify,
  versao: VersaoBloco = 'completa'
): string {
  if (tipo === 'treino') {
    if (versao !== 'completa' && config.playlistTreinoLeve?.trim()) {
      return normalizarLinkSpotify(config.playlistTreinoLeve);
    }
    return normalizarLinkSpotify(config.playlistTreino?.trim() || SPOTIFY_PADRAO.playlistTreino);
  }
  return normalizarLinkSpotify(config.playlistEstudo?.trim() || SPOTIFY_PADRAO.playlistEstudo);
}

/**
 * Abre a playlist no app nativo do Spotify (via URI `spotify:...`) no celular,
 * com fallback automático para a URL web caso o app não esteja instalado.
 */
export async function abrirPlaylistSpotify(
  tipo: TipoBloco,
  config: ConfigSpotify,
  versao: VersaoBloco = 'completa'
): Promise<{ aberto: boolean; url: string }> {
  const url = playlistParaBloco(tipo, config, versao);
  const recurso = extrairRecursoSpotify(url);
  if (!recurso) return { aberto: false, url };

  if (Platform.OS !== 'web') {
    try {
      const podeNativo = await Linking.canOpenURL(recurso.uri);
      if (podeNativo) {
        await Linking.openURL(recurso.uri);
        return { aberto: true, url: recurso.uri };
      }
    } catch {
      // Cai para URL web abaixo
    }
  }

  try {
    await Linking.openURL(recurso.webUrl);
    return { aberto: true, url: recurso.webUrl };
  } catch {
    return { aberto: false, url: recurso.webUrl };
  }
}
