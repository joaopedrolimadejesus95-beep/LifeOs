import { Linking } from 'react-native';

import type { TipoBloco } from '@/types/dominio';

export type ConfigSpotify = {
  playlistEstudo: string;
  playlistTreino: string;
};

export const SPOTIFY_PADRAO: ConfigSpotify = {
  playlistEstudo: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn', // Lo-Fi Beats
  playlistTreino: 'https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP', // Beast Mode
};

/** Converte URL https://open.spotify.com/playlist/ID ou URI spotify:playlist:ID para URL web/deep link */
export function normalizarLinkSpotify(valor: string): string {
  const v = valor.trim();
  if (!v) return '';
  if (v.startsWith('spotify:playlist:')) {
    const id = v.replace('spotify:playlist:', '');
    return `https://open.spotify.com/playlist/${id}`;
  }
  return v;
}

export function playlistParaBloco(tipo: TipoBloco, config: ConfigSpotify): string {
  if (tipo === 'treino') return normalizarLinkSpotify(config.playlistTreino || SPOTIFY_PADRAO.playlistTreino);
  return normalizarLinkSpotify(config.playlistEstudo || SPOTIFY_PADRAO.playlistEstudo);
}

export async function abrirPlaylistSpotify(tipo: TipoBloco, config: ConfigSpotify): Promise<boolean> {
  const url = playlistParaBloco(tipo, config);
  if (!url) return false;
  const pode = await Linking.canOpenURL(url);
  if (!pode) return false;
  await Linking.openURL(url);
  return true;
}
