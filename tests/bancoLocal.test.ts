import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  cadastrarUsuarioLocal,
  definirSessaoLocal,
  entrarComGoogleDemo,
  entrarUsuarioLocal,
  listarUsuariosLocais,
  obterSessaoLocal,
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
});
