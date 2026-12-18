import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  cadastrarUsuarioLocal,
  definirSessaoLocal,
  entrarComGoogleDemo,
  entrarOuCriarPorCodigoEmail,
  entrarUsuarioLocal,
  gerarCodigoEmail,
  listarUsuariosLocais,
  obterSessaoLocal,
  validarCodigoEmail,
} from '@/lib/bancoLocal';

describe('bancoLocal.ts', () => {
  it('cadastra usuário com senha hash, valida duplicidade e faz login', async () => {
    const criado = await cadastrarUsuarioLocal({
      nome: 'João Pedro',
      email: 'Joao@Exemplo.com',
      senha: 'segredo123',
    });

    assert.equal(criado.email, 'joao@exemplo.com');
    assert.equal(criado.provedor, 'email');
    assert.ok(criado.senhaHash && criado.senhaHash !== 'segredo123');

    const sessao = await obterSessaoLocal();
    assert.equal(sessao?.id, criado.id);

    await assert.rejects(
      () => cadastrarUsuarioLocal({ nome: 'Outro', email: 'joao@exemplo.com', senha: '1234' }),
      /Já existe uma conta/
    );

    await assert.rejects(
      () => entrarUsuarioLocal({ email: 'joao@exemplo.com', senha: 'errada' }),
      /Senha incorreta/
    );

    await definirSessaoLocal(null);
    assert.equal(await obterSessaoLocal(), null);

    const logado = await entrarUsuarioLocal({ email: 'joao@exemplo.com', senha: 'segredo123' });
    assert.equal(logado.id, criado.id);
  });

  it('entra com Google demo e reutiliza conta existente pelo e-mail', async () => {
    const g1 = await entrarComGoogleDemo({ nome: 'João Google', email: 'joao@gmail.com' });
    assert.equal(g1.provedor, 'google');

    const g2 = await entrarComGoogleDemo({ nome: 'João', email: 'JOAO@gmail.com' });
    assert.equal(g2.id, g1.id);

    const todos = await listarUsuariosLocais();
    assert.equal(todos.filter((u) => u.email === 'joao@gmail.com').length, 1);
  });

  it('gera, valida código de 6 dígitos e faz login sem senha por e-mail', async () => {
    const codigo = await gerarCodigoEmail('codigo@lifeos.app');
    assert.match(codigo, /^\d{6}$/);

    await assert.rejects(
      () => validarCodigoEmail('codigo@lifeos.app', '000000'),
      /Código incorreto/
    );

    const usuario = await entrarOuCriarPorCodigoEmail({
      email: 'codigo@lifeos.app',
      codigo,
    });
    assert.equal(usuario.email, 'codigo@lifeos.app');
    assert.equal(usuario.emailVerificado, true);

    await assert.rejects(
      () => validarCodigoEmail('codigo@lifeos.app', codigo),
      /Nenhum código ativo/
    );
  });

  it('bloqueia tomada de conta pelo Google Demo e limita tentativas de código e senha', async () => {
    const conta = await cadastrarUsuarioLocal({
      nome: 'Vitima',
      email: 'vitima@lifeos.app',
      senha: 'minha-senha-segura',
    });
    assert.ok(conta.salt && conta.salt.length === 32);

    // Google Demo não pode invadir conta cadastrada com senha
    await assert.rejects(
      () => entrarComGoogleDemo({ nome: 'Atacante', email: 'vitima@lifeos.app' }),
      /já está cadastrado com senha/
    );

    // Bloqueia após 5 tentativas erradas no código de 6 dígitos
    const cod = await gerarCodigoEmail('brute@lifeos.app');
    assert.match(cod, /^\d{6}$/);
    for (let i = 0; i < 4; i++) {
      await assert.rejects(() => validarCodigoEmail('brute@lifeos.app', '000001'), /Código incorreto/);
    }
    await assert.rejects(
      () => validarCodigoEmail('brute@lifeos.app', '000001'),
      /Muitas tentativas incorretas/
    );
    await assert.rejects(
      () => validarCodigoEmail('brute@lifeos.app', cod),
      /Nenhum código ativo/
    );

    // Bloqueia após 5 senhas erradas
    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        () => entrarUsuarioLocal({ email: 'vitima@lifeos.app', senha: 'errada' }),
        /Senha incorreta/
      );
    }
    await assert.rejects(
      () => entrarUsuarioLocal({ email: 'vitima@lifeos.app', senha: 'errada' }),
      /bloqueada por 1 minuto/
    );
  });
});
