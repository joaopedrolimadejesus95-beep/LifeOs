import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  atualizarPerfilUsuarioLocal,
  cadastrarUsuarioLocal,
  definirSessaoLocal,
  entrarComGoogleDemo,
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
      /E-mail ou senha inválidos/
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

  it('gera, valida código de 6 dígitos para cadastro e impede reuso ou e-mail já existente', async () => {
    const codigo = await gerarCodigoEmail('novo@lifeos.app');
    assert.match(codigo, /^\d{6}$/);

    await assert.rejects(
      () => validarCodigoEmail('novo@lifeos.app', '000000'),
      /Código incorreto/
    );

    await validarCodigoEmail('novo@lifeos.app', codigo);
    const criado = await cadastrarUsuarioLocal({
      nome: 'Novo Usuário',
      email: 'novo@lifeos.app',
      senha: 'minha-senha',
    });
    assert.equal(criado.emailVerificado, true);

    await assert.rejects(
      () => gerarCodigoEmail('novo@lifeos.app'),
      /Já existe uma conta/
    );

    await assert.rejects(
      () => validarCodigoEmail('novo@lifeos.app', codigo),
      /Nenhum código ativo/
    );
  });

  it('bloqueia tomada de conta, enumeração e persiste bloqueio após 5 senhas erradas', async () => {
    const conta = await cadastrarUsuarioLocal({
      nome: 'Vitima',
      email: 'vitima@lifeos.app',
      senha: 'minha-senha-segura',
    });
    assert.ok(conta.salt && conta.salt.length === 32);

    await assert.rejects(
      () => entrarComGoogleDemo({ nome: 'Atacante', email: 'vitima@lifeos.app' }),
      /já está cadastrado com senha/
    );

    // Mensagem idêntica para e-mail inexistente (anti-enumeração)
    await assert.rejects(
      () => entrarUsuarioLocal({ email: 'naoexiste@lifeos.app', senha: '1234' }),
      /E-mail ou senha inválidos/
    );

    // Bloqueia após 5 tentativas erradas no código de 6 dígitos
    const cod = await gerarCodigoEmail('brute@lifeos.app');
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

    // Bloqueia após 5 senhas erradas (persistido em storage)
    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        () => entrarUsuarioLocal({ email: 'vitima@lifeos.app', senha: 'errada' }),
        /E-mail ou senha inválidos/
      );
    }
    await assert.rejects(
      () => entrarUsuarioLocal({ email: 'vitima@lifeos.app', senha: 'errada' }),
      /Muitas tentativas incorretas/
    );
    await assert.rejects(
      () => entrarUsuarioLocal({ email: 'vitima@lifeos.app', senha: 'minha-senha-segura' }),
      /Aguarde 1 minuto/
    );
  });

  it('atualiza perfil de conta local e modo visitante', async () => {
    const u = await cadastrarUsuarioLocal({
      nome: 'Perfil Teste',
      email: 'perfil@lifeos.app',
      senha: 'senha123',
    });

    const editado = await atualizarPerfilUsuarioLocal(u.id, {
      nome: 'Perfil Editado',
      objetivo: 'Passar em Cálculo II',
      bio: 'Foco à noite',
      avatarEmoji: '🚀',
      avatarCor: '#16A34A',
      avatarFoto: 'data:image/jpeg;base64,/9j/4AAQ',
    });
    assert.equal(editado?.nome, 'Perfil Editado');
    assert.equal(editado?.objetivo, 'Passar em Cálculo II');
    assert.equal(editado?.avatarEmoji, '🚀');
    assert.equal(editado?.avatarFoto, 'data:image/jpeg;base64,/9j/4AAQ');

    const semFoto = await atualizarPerfilUsuarioLocal(u.id, { avatarFoto: '' });
    assert.equal(semFoto?.avatarFoto, undefined);

    await definirSessaoLocal('convidado');
    const demoEditado = await atualizarPerfilUsuarioLocal('convidado', {
      nome: 'Convidado VIP',
      objetivo: 'Treinar 4x',
      avatarFoto: 'https://exemplo.com/avatar.jpg',
    });
    assert.equal(demoEditado?.nome, 'Convidado VIP');
    assert.equal((await obterSessaoLocal())?.objetivo, 'Treinar 4x');
    assert.equal((await obterSessaoLocal())?.avatarFoto, 'https://exemplo.com/avatar.jpg');
  });
});
