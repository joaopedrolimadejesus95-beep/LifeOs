import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  atualizarAutorizacaoIaLgpd,
  lerConsentimentoLgpd,
  montarExportacaoDadosLgpd,
  revogarConsentimentoLgpd,
  salvarConsentimentoLgpd,
  SECOES_TERMOS_LGPD,
  VERSAO_TERMOS_LGPD,
} from '@/lib/lgpd';

describe('lgpd.ts', () => {
  it('salva, lê, atualiza autorização de IA e revoga consentimento LGPD', async () => {
    await revogarConsentimentoLgpd();
    assert.equal(await lerConsentimentoLgpd(), null);

    const salvo = await salvarConsentimentoLgpd(true);
    assert.equal(salvo.aceito, true);
    assert.equal(salvo.versao, VERSAO_TERMOS_LGPD);
    assert.equal(salvo.autorizouIa, true);

    const lido = await lerConsentimentoLgpd();
    assert.equal(lido?.aceito, true);
    assert.equal(lido?.autorizouIa, true);

    const atualizado = await atualizarAutorizacaoIaLgpd(false);
    assert.equal(atualizado.autorizouIa, false);
    assert.equal((await lerConsentimentoLgpd())?.autorizouIa, false);

    await revogarConsentimentoLgpd();
    assert.equal(await lerConsentimentoLgpd(), null);
  });

  it('gera JSON de exportação LGPD e inclui seções obrigatórias dos termos', () => {
    assert.equal(SECOES_TERMOS_LGPD.length >= 4, true);

    const json = montarExportacaoDadosLgpd({
      usuario: { id: 'u1', nome: 'João', email: 'joao@exemplo.com', provedor: 'email' },
      consentimento: {
        aceito: true,
        versao: VERSAO_TERMOS_LGPD,
        aceitoEm: '2026-12-18T12:00:00.000Z',
        autorizouIa: true,
      },
      rotina: { treinos: [], materias: [] },
    });

    const parsed = JSON.parse(json);
    assert.equal(parsed.versaoTermos, VERSAO_TERMOS_LGPD);
    assert.equal(parsed.titular.email, 'joao@exemplo.com');
    assert.equal(parsed.consentimentoLgpd.aceito, true);
  });
});
