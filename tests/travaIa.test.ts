import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { interpretarMensagemLocal } from '@/lib/interpretadorChat';
import { deveEconomizarGemini, responderComLlmLocalLimitada } from '@/lib/llmLocalLimitada';
import {
  COOLDOWN_CHAMADA_MS,
  lerCacheRespostaIa,
  MAX_CHAMADAS_POR_MIN,
  podeChamarGemini,
  registrarFalhaGemini,
  registrarSucessoGemini,
  registrarTentativaGemini,
  resetarTravaIa,
  salvarCacheRespostaIa,
} from '@/lib/travaIa';

describe('travaIa.ts e llmLocalLimitada.ts', () => {
  beforeEach(() => {
    resetarTravaIa();
  });

  it('aplica cooldown entre chamadas e limite por minuto', () => {
    const t0 = 1_700_000_000_000;
    assert.equal(podeChamarGemini(t0).permitido, true);

    registrarTentativaGemini(t0);
    const logoDepois = podeChamarGemini(t0 + 500);
    assert.equal(logoDepois.permitido, false);
    assert.equal(logoDepois.motivo, 'cooldown');

    // Simula chamadas espaçadas além do cooldown até atingir MAX_CHAMADAS_POR_MIN
    let t = t0;
    for (let i = 1; i < MAX_CHAMADAS_POR_MIN; i++) {
      t += COOLDOWN_CHAMADA_MS + 100;
      assert.equal(podeChamarGemini(t).permitido, true);
      registrarTentativaGemini(t);
    }

    const bloqueioMin = podeChamarGemini(t + COOLDOWN_CHAMADA_MS + 100);
    assert.equal(bloqueioMin.permitido, false);
    assert.equal(bloqueioMin.motivo, 'limite_minuto');
  });

  it('abre circuit-breaker em 429 imediatamente e após 2 falhas genéricas', () => {
    const t0 = 1_700_000_000_000;
    const f1 = registrarFalhaGemini(new Error('Network error'), t0);
    assert.equal(f1.circuitoAberto, false);

    const f2 = registrarFalhaGemini(new Error('503 Service Unavailable'), t0 + 1000);
    assert.equal(f2.circuitoAberto, true);
    assert.equal(f2.cotaEsgotada, false);
    assert.equal(podeChamarGemini(t0 + 5000).motivo, 'circuito_aberto');

    registrarSucessoGemini();
    assert.equal(podeChamarGemini(t0 + 5000).permitido, true);

    const cota = registrarFalhaGemini(new Error('429 RESOURCE_EXHAUSTED quota exceeded'), t0 + 6000);
    assert.equal(cota.circuitoAberto, true);
    assert.equal(cota.cotaEsgotada, true);
    assert.equal(podeChamarGemini(t0 + 60_000).permitido, false);
  });

  it('armazena e expira cache de respostas curtas', () => {
    const t0 = 1_700_000_000_000;
    salvarCacheRespostaIa('chave_1', { texto: 'ok' }, t0);
    assert.deepEqual(lerCacheRespostaIa('chave_1', t0 + 5000), { texto: 'ok' });
    assert.equal(lerCacheRespostaIa('chave_1', t0 + 40_000), null);
  });

  it('economiza Gemini para comandos triviais e mantém perguntas abertas', () => {
    assert.equal(deveEconomizarGemini('Oi!', []), true);
    assert.equal(deveEconomizarGemini('O que tenho hoje?', []), true);
    assert.equal(
      deveEconomizarGemini('Dia caótico hoje', [{ tipo: 'dia_caotico', resumo: 'Caótico' }]),
      true
    );
    assert.equal(deveEconomizarGemini('Me explica derivadas em 15 minutos', []), false);
    assert.equal(deveEconomizarGemini('Cria uma playlist de rock pro treino', []), false);
  });

  it('LLM limitada responde fallback conversacional com aviso transparente quando Gemini cai', () => {
    const msg = 'Me dá questões de revisão para Cálculo';
    const baseLocal = interpretarMensagemLocal(msg);
    const resp = responderComLlmLocalLimitada({
      mensagem: msg,
      baseLocal,
      motivo: 'circuito_aberto',
      esperarSeg: 120,
    });

    assert.equal(resp.origem, 'local');
    assert.equal(resp.motivoFallback, 'circuito_aberto');
    assert.match(resp.respostaTexto, /Gemini indisponível/i);
    assert.match(resp.respostaTexto, /auto-teste/i);

    const oi = responderComLlmLocalLimitada({
      mensagem: 'Oi',
      baseLocal: interpretarMensagemLocal('Oi'),
      motivo: 'economia',
    });
    assert.match(oi.respostaTexto, /modo/i);
    assert.equal(oi.respostaTexto.includes('Gemini indisponível'), false);
  });
});
