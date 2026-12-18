import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Linking } from 'react-native';

import {
  abrirPlaylistSpotify,
  extrairRecursoSpotify,
  normalizarLinkSpotify,
  playlistParaBloco,
  SPOTIFY_PADRAO,
  urlBuscaSpotify,
} from '@/lib/spotify';

describe('spotify.ts', () => {
  it('extrai tipo, id, uri e url web de links e URIs válidos', () => {
    const porUrl = extrairRecursoSpotify(
      'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn?si=abc123'
    );
    assert.deepEqual(porUrl, {
      tipo: 'playlist',
      id: '37i9dQZF1DWWQRwui0ExPn',
      uri: 'spotify:playlist:37i9dQZF1DWWQRwui0ExPn',
      webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
    });

    const porUri = extrairRecursoSpotify('spotify:album:12345ABC');
    assert.equal(porUri?.tipo, 'album');
    assert.equal(porUri?.webUrl, 'https://open.spotify.com/album/12345ABC');

    const comIntl = extrairRecursoSpotify('https://open.spotify.com/intl-pt/show/999xyz');
    assert.equal(comIntl?.tipo, 'show');
    assert.equal(comIntl?.uri, 'spotify:show:999xyz');

    assert.equal(extrairRecursoSpotify('https://youtube.com/watch?v=123'), null);
    assert.equal(extrairRecursoSpotify('   '), null);
  });

  it('normaliza URI do Spotify para URL web limpa', () => {
    assert.equal(
      normalizarLinkSpotify('spotify:playlist:abc123'),
      'https://open.spotify.com/playlist/abc123'
    );
  });

  it('escolhe playlist de acordo com tipo e versão do bloco', () => {
    const cfg = {
      playlistEstudo: 'spotify:playlist:estudo1',
      playlistTreino: 'spotify:playlist:treinoPesado',
      playlistTreinoLeve: 'spotify:playlist:treinoLeve',
    };

    assert.equal(
      playlistParaBloco('estudo', cfg, 'completa'),
      'https://open.spotify.com/playlist/estudo1'
    );
    assert.equal(
      playlistParaBloco('entrega', cfg, 'express'),
      'https://open.spotify.com/playlist/estudo1'
    );
    assert.equal(
      playlistParaBloco('treino', cfg, 'completa'),
      'https://open.spotify.com/playlist/treinoPesado'
    );
    assert.equal(
      playlistParaBloco('treino', cfg, 'express'),
      'https://open.spotify.com/playlist/treinoLeve'
    );
    assert.equal(
      playlistParaBloco('treino', cfg, 'micro'),
      'https://open.spotify.com/playlist/treinoLeve'
    );
  });

  it('tenta abrir URI nativa no Android e faz fallback para URL web se necessário', async () => {
    const linkingMock = Linking as unknown as { _canOpen: boolean; _opened: string[] };
    linkingMock._opened = [];
    linkingMock._canOpen = true;

    const r1 = await abrirPlaylistSpotify('estudo', SPOTIFY_PADRAO, 'completa');
    assert.equal(r1.aberto, true);
    assert.equal(r1.url, 'spotify:playlist:37i9dQZF1DWWQRwui0ExPn');

    linkingMock._canOpen = false;
    const r2 = await abrirPlaylistSpotify('treino', SPOTIFY_PADRAO, 'completa');
    assert.equal(r2.aberto, true);
    assert.equal(r2.url, 'https://open.spotify.com/playlist/37i9dQZF1DX76Wlfdnj7AP');
  });

  it('gera URL de busca segura no Spotify para faixas sugeridas', () => {
    assert.equal(
      urlBuscaSpotify('Nujabes Feather'),
      'https://open.spotify.com/search/Nujabes%20Feather'
    );
  });
});
