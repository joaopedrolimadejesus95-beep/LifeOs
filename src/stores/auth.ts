import type { Session } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';

import { supabase, supabaseConfigurado } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

type EstadoAuth = {
  sessao: Session | null;
  /** Permite navegar pelo app sem Supabase configurado (Fase 0) */
  modoDemo: boolean;
  carregando: boolean;
  erro: string | null;
  iniciar: () => () => void;
  entrarComGoogle: () => Promise<void>;
  entrarModoDemo: () => void;
  sair: () => Promise<void>;
};

export const useAuth = create<EstadoAuth>((set) => ({
  sessao: null,
  modoDemo: false,
  carregando: true,
  erro: null,

  iniciar: () => {
    if (!supabaseConfigurado) {
      set({ carregando: false });
      return () => {};
    }
    supabase.auth.getSession().then(({ data }) => set({ sessao: data.session, carregando: false }));
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => set({ sessao }));
    return () => data.subscription.unsubscribe();
  },

  entrarComGoogle: async () => {
    set({ erro: null });
    if (!supabaseConfigurado) {
      set({ erro: 'Configure o Supabase no arquivo .env para entrar com Google.' });
      return;
    }
    try {
      const redirectTo = makeRedirectUri({ path: 'auth' });
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error || !data.url) throw error ?? new Error('URL de login não recebida');

      const resultado = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (resultado.type !== 'success') return;

      const code = new URL(resultado.url).searchParams.get('code');
      if (!code) throw new Error('Código de autorização ausente');

      const { error: erroTroca } = await supabase.auth.exchangeCodeForSession(code);
      if (erroTroca) throw erroTroca;
    } catch (e) {
      set({ erro: e instanceof Error ? e.message : 'Falha ao entrar' });
    }
  },

  entrarModoDemo: () => set({ modoDemo: true, erro: null }),

  sair: async () => {
    if (supabaseConfigurado) await supabase.auth.signOut();
    set({ sessao: null, modoDemo: false });
  },
}));

export const useLogado = () => useAuth((s) => s.sessao !== null || s.modoDemo);
