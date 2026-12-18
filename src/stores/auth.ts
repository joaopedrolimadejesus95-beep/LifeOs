import type { Session } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { create } from 'zustand';

import {
  atualizarPerfilUsuarioLocal,
  cadastrarUsuarioLocal,
  consumirCodigoEmail,
  definirSessaoLocal,
  entrarComGoogleDemo,
  entrarUsuarioLocal,
  gerarCodigoEmail,
  listarUsuariosLocais,
  obterSessaoLocal,
  validarCodigoEmail,
  type PatchPerfil,
  type UsuarioLocal,
} from '@/lib/bancoLocal';
import { validarFotoPerfil } from '@/lib/fotoPerfil';
import { supabase, supabaseConfigurado } from '@/lib/supabase';
import { cancelarSincronizacaoNuvem } from '@/lib/syncSupabase';
import { useRotina } from '@/stores/rotina';

WebBrowser.maybeCompleteAuthSession();

const trocasPkceEmCurso = new Map<string, Promise<boolean>>();

type EstadoAuth = {
  sessao: Session | null;
  usuarioAtual: UsuarioLocal | null;
  contasSalvas: UsuarioLocal[];
  modoDemo: boolean;
  carregando: boolean;
  erro: string | null;
  iniciar: () => () => void;
  cadastrarComEmail: (nome: string, email: string, senha: string) => Promise<boolean>;
  entrarComEmail: (email: string, senha: string) => Promise<boolean>;
  solicitarCodigoPorEmail: (email: string) => Promise<{ enviado: boolean; codigoDemo?: string }>;
  confirmarCadastroComCodigo: (params: {
    nome: string;
    email: string;
    senha: string;
    codigo: string;
  }) => Promise<boolean>;
  entrarComGoogle: (demo?: { nome: string; email: string }) => Promise<boolean>;
  concluirOAuthCallback: (code: string) => Promise<boolean>;
  atualizarPerfil: (patch: PatchPerfil) => Promise<boolean>;
  entrarModoDemo: () => Promise<void>;
  sair: () => Promise<void>;
  limparErro: () => void;
};

function usuarioDeSessao(sessao: Session): UsuarioLocal {
  const provedor = sessao.user.app_metadata?.provider === 'google' ? 'google' : 'email';
  const meta = sessao.user.user_metadata ?? {};
  return {
    id: sessao.user.id,
    nome: (meta.full_name as string | undefined) || sessao.user.email || 'Usuário',
    email: sessao.user.email || '',
    provedor,
    objetivo: (meta.objetivo as string | undefined) || undefined,
    bio: (meta.bio as string | undefined) || undefined,
    avatarEmoji: (meta.avatar_emoji as string | undefined) || undefined,
    avatarCor: (meta.avatar_cor as string | undefined) || undefined,
    avatarFoto: validarFotoPerfil(
      (meta.avatar_foto as string | undefined) ||
        (meta.avatar_url as string | undefined) ||
        (meta.picture as string | undefined)
    ),
    criadoEm: sessao.user.created_at,
  };
}

export const useAuth = create<EstadoAuth>((set, get) => ({
  sessao: null,
  usuarioAtual: null,
  contasSalvas: [],
  modoDemo: false,
  carregando: true,
  erro: null,

  limparErro: () => set({ erro: null }),

  iniciar: () => {
    void listarUsuariosLocais().then((contasSalvas) => set({ contasSalvas }));

    if (!supabaseConfigurado) {
      void obterSessaoLocal()
        .then((usuarioAtual) =>
          set({
            usuarioAtual,
            modoDemo: usuarioAtual?.id === 'convidado',
            carregando: false,
          })
        )
        .catch(() =>
          set({
            usuarioAtual: null,
            modoDemo: false,
            carregando: false,
          })
        );
      return () => {};
    }

    let ativo = true;
    let eventoAuthRecebido = false;

    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (!ativo) return;
      eventoAuthRecebido = true;
      if (sessao) {
        set({
          sessao,
          usuarioAtual: usuarioDeSessao(sessao),
          modoDemo: false,
          carregando: false,
        });
      } else if (evento === 'SIGNED_OUT') {
        set({ sessao: null, usuarioAtual: null, modoDemo: false, carregando: false });
      }
    });

    supabase.auth
      .getSession()
      .then(async ({ data: res }) => {
        if (!ativo || eventoAuthRecebido) return;
        if (res.session) {
          set({
            sessao: res.session,
            usuarioAtual: usuarioDeSessao(res.session),
            carregando: false,
          });
        } else {
          const local = await obterSessaoLocal();
          if (!ativo || eventoAuthRecebido) return;
          set({
            sessao: null,
            usuarioAtual: local,
            modoDemo: local?.id === 'convidado',
            carregando: false,
          });
        }
      })
      .catch(async () => {
        if (!ativo || eventoAuthRecebido) return;
        const local = await obterSessaoLocal().catch(() => null);
        if (!ativo) return;
        set({
          sessao: null,
          usuarioAtual: local,
          modoDemo: local?.id === 'convidado',
          carregando: false,
        });
      });

    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  },

  cadastrarComEmail: async (nome, email, senha) => {
    set({ erro: null });
    try {
      if (supabaseConfigurado) {
        if (nome.trim().length < 2) {
          throw new Error('Informe seu nome (mínimo 2 caracteres).');
        }
        if (senha.length < 6) {
          throw new Error('A senha precisa ter pelo menos 6 caracteres.');
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password: senha,
          options: { data: { full_name: nome.trim() } },
        });
        if (error) throw error;
        if (data.session) {
          set({ sessao: data.session, usuarioAtual: usuarioDeSessao(data.session), modoDemo: false });
          return true;
        }
        throw new Error('Conta criada! Confirme seu e-mail pelo link enviado para entrar.');
      }

      const usuario = await cadastrarUsuarioLocal({ nome, email, senha });
      const contasSalvas = await listarUsuariosLocais();
      set({ usuarioAtual: usuario, contasSalvas, modoDemo: false });
      return true;
    } catch (e) {
      set({ erro: e instanceof Error ? e.message : 'Não foi possível criar a conta.' });
      return false;
    }
  },

  entrarComEmail: async (email, senha) => {
    set({ erro: null });
    try {
      if (supabaseConfigurado) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password: senha,
        });
        if (error) throw error;
        if (data.session) {
          set({ sessao: data.session, usuarioAtual: usuarioDeSessao(data.session), modoDemo: false });
          return true;
        }
        throw new Error('Não foi possível iniciar a sessão.');
      }

      const usuario = await entrarUsuarioLocal({ email, senha });
      set({ usuarioAtual: usuario, modoDemo: false });
      return true;
    } catch (e) {
      set({ erro: e instanceof Error ? e.message : 'E-mail ou senha inválidos.' });
      return false;
    }
  },

  solicitarCodigoPorEmail: async (email) => {
    set({ erro: null });
    try {
      const codigo = await gerarCodigoEmail(email);
      if (supabaseConfigurado) {
        const { error } = await supabase.functions.invoke('enviar-resumo-email', {
          body: { para: email.trim().toLowerCase(), tipo: 'codigo', codigo },
        });
        if (error) {
          throw new Error('Não foi possível enviar o código por e-mail. Tente novamente.');
        }
        return { enviado: true };
      }
      // Modo demonstração (sem nuvem configurada)
      return { enviado: true, codigoDemo: codigo };
    } catch (e) {
      set({ erro: e instanceof Error ? e.message : 'Não foi possível enviar o código.' });
      return { enviado: false };
    }
  },

  confirmarCadastroComCodigo: async ({ nome, email, senha, codigo }) => {
    set({ erro: null });
    try {
      await validarCodigoEmail(email, codigo, { manterAposValidacao: true });
      const ok = await get().cadastrarComEmail(nome, email, senha);
      if (ok) {
        await consumirCodigoEmail(email);
      }
      return ok;
    } catch (e) {
      set({ erro: e instanceof Error ? e.message : 'Código inválido.' });
      return false;
    }
  },

  entrarComGoogle: async (demo) => {
    set({ erro: null });
    if (!supabaseConfigurado) {
      if (!demo) {
        set({ erro: 'Informe seu nome e e-mail Google para continuar no modo demonstração.' });
        return false;
      }
      try {
        const usuario = await entrarComGoogleDemo(demo);
        const contasSalvas = await listarUsuariosLocais();
        set({ usuarioAtual: usuario, contasSalvas, modoDemo: false });
        return true;
      } catch (e) {
        set({ erro: e instanceof Error ? e.message : 'Falha ao entrar com Google.' });
        return false;
      }
    }

    try {
      const redirectTo = makeRedirectUri({ scheme: 'lifeos', path: 'auth' });
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error || !data.url) throw error ?? new Error('URL de login não recebida');

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.assign(data.url);
        return true;
      }

      const resultado = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (resultado.type !== 'success') return false;

      const code = new URL(resultado.url).searchParams.get('code');
      if (!code) throw new Error('Código de autorização ausente');

      return await get().concluirOAuthCallback(code);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Falha ao entrar com Google.';
      const mensagem = /provider is not enabled|unsupported provider/i.test(msg)
        ? 'Login com Google ainda não está ativado no Supabase (Authentication → Providers → Google). Use E-mail ou ative o provedor lá.'
        : msg;
      set({ erro: mensagem });
      return false;
    }
  },

  concluirOAuthCallback: async (code) => {
    const emCurso = trocasPkceEmCurso.get(code);
    if (emCurso) return emCurso;

    const tarefa = (async () => {
      set({ erro: null });
      try {
        const { data: atual } = await supabase.auth.getSession();
        if (atual.session) {
          set({
            sessao: atual.session,
            usuarioAtual: usuarioDeSessao(atual.session),
            modoDemo: false,
          });
          return true;
        }

        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
        if (data.session) {
          set({
            sessao: data.session,
            usuarioAtual: usuarioDeSessao(data.session),
            modoDemo: false,
          });
          return true;
        }
        return false;
      } catch (e) {
        set({ erro: e instanceof Error ? e.message : 'Não foi possível concluir o login.' });
        return false;
      } finally {
        trocasPkceEmCurso.delete(code);
      }
    })();

    trocasPkceEmCurso.set(code, tarefa);
    return tarefa;
  },

  entrarModoDemo: async () => {
    await definirSessaoLocal('convidado');
    const sessaoDemo = await obterSessaoLocal();
    set({
      usuarioAtual: sessaoDemo ?? {
        id: 'convidado',
        nome: 'Visitante',
        email: 'modo-offline@lifeos.app',
        provedor: 'demo',
        criadoEm: new Date().toISOString(),
      },
      modoDemo: true,
      erro: null,
    });
  },

  atualizarPerfil: async (patch) => {
    set({ erro: null });
    const atual = get().usuarioAtual;
    if (!atual) return false;
    const nomeLimpo = patch.nome !== undefined ? patch.nome.trim() : atual.nome;
    if (nomeLimpo.length < 2) {
      set({ erro: 'Informe seu nome (mínimo 2 letras).' });
      return false;
    }

    try {
      const sessao = get().sessao;
      const fotoPatch =
        patch.avatarFoto !== undefined ? validarFotoPerfil(patch.avatarFoto) ?? '' : undefined;
      if (supabaseConfigurado && sessao) {
        const { data, error } = await supabase.auth.updateUser({
          data: {
            full_name: nomeLimpo,
            objetivo: patch.objetivo !== undefined ? patch.objetivo.trim() : (atual.objetivo ?? ''),
            bio: patch.bio !== undefined ? patch.bio.trim() : (atual.bio ?? ''),
            avatar_emoji: patch.avatarEmoji !== undefined ? patch.avatarEmoji : (atual.avatarEmoji ?? ''),
            avatar_cor: patch.avatarCor !== undefined ? patch.avatarCor : (atual.avatarCor ?? ''),
            avatar_foto: fotoPatch !== undefined ? fotoPatch : (atual.avatarFoto ?? ''),
          },
        });
        if (error) throw error;
        const { error: erroPerfil } = await supabase
          .from('perfis')
          .update({ nome: nomeLimpo })
          .eq('id', sessao.user.id);
        if (erroPerfil) throw erroPerfil;
        const atualizado = data.user
          ? {
              ...atual,
              nome: nomeLimpo,
              objetivo: patch.objetivo !== undefined ? patch.objetivo.trim() : atual.objetivo,
              bio: patch.bio !== undefined ? patch.bio.trim() : atual.bio,
              avatarEmoji: patch.avatarEmoji !== undefined ? patch.avatarEmoji : atual.avatarEmoji,
              avatarCor: patch.avatarCor !== undefined ? patch.avatarCor : atual.avatarCor,
              avatarFoto: fotoPatch !== undefined ? (fotoPatch || undefined) : atual.avatarFoto,
            }
          : atual;
        set({ usuarioAtual: atualizado });
        return true;
      }

      const salvo = await atualizarPerfilUsuarioLocal(atual.id, {
        ...patch,
        nome: nomeLimpo,
        ...(fotoPatch !== undefined ? { avatarFoto: fotoPatch } : {}),
      });
      const contasSalvas = await listarUsuariosLocais();
      set({
        usuarioAtual: salvo ?? {
          ...atual,
          ...patch,
          nome: nomeLimpo,
          avatarFoto: fotoPatch !== undefined ? (fotoPatch || undefined) : atual.avatarFoto,
        },
        contasSalvas,
      });
      return true;
    } catch (e) {
      set({ erro: e instanceof Error ? e.message : 'Não foi possível salvar seu perfil.' });
      return false;
    }
  },

  sair: async () => {
    cancelarSincronizacaoNuvem();
    try {
      if (supabaseConfigurado) await supabase.auth.signOut();
    } catch {
      // garante saída local mesmo offline ou com sessão já expirada
    }
    await definirSessaoLocal(null);
    useRotina.getState().resetarSessao();
    set({ sessao: null, usuarioAtual: null, modoDemo: false, erro: null });
  },
}));

export const useLogado = () => useAuth((s) => s.usuarioAtual !== null || s.sessao !== null || s.modoDemo);
