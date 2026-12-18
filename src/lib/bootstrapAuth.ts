import type { Session } from '@supabase/supabase-js';

export type AuthClienteMinimo = {
  onAuthStateChange: (
    cb: (evento: string, sessao: Session | null) => void
  ) => { data: { subscription: { unsubscribe: () => void } } };
  getSession: () => Promise<{ data: { session: Session | null } }>;
};

export type ResultadoBootstrap =
  | { tipo: 'supabase'; sessao: Session }
  | { tipo: 'sem_sessao' }
  | { tipo: 'saiu' };

/**
 * Coordena onAuthStateChange + getSession do Supabase com timeout de segurança.
 * No Supabase v2, onAuthStateChange dispara INITIAL_SESSION com sessao=null antes
 * do getSession resolver; tratar esse evento evita tela de loading infinita no boot.
 */
export function iniciarListenerSupabaseAuth(params: {
  auth: AuthClienteMinimo;
  aoResolver: (resultado: ResultadoBootstrap) => void;
  timeoutMs?: number;
}): () => void {
  let ativo = true;
  let resolvidoInicial = false;
  let eventoAuthRecebido = false;

  const timer = setTimeout(() => {
    if (!ativo || resolvidoInicial) return;
    resolvidoInicial = true;
    params.aoResolver({ tipo: 'sem_sessao' });
  }, params.timeoutMs ?? 2500);

  const finalizar = (res: ResultadoBootstrap) => {
    if (!ativo) return;
    resolvidoInicial = true;
    clearTimeout(timer);
    params.aoResolver(res);
  };

  const { data } = params.auth.onAuthStateChange((evento, sessao) => {
    if (!ativo) return;
    eventoAuthRecebido = true;
    if (sessao) {
      finalizar({ tipo: 'supabase', sessao });
      return;
    }
    if (evento === 'SIGNED_OUT') {
      finalizar({ tipo: 'saiu' });
      return;
    }
    if (evento === 'INITIAL_SESSION') {
      finalizar({ tipo: 'sem_sessao' });
    }
  });

  Promise.resolve(params.auth.getSession())
    .then(({ data: res }) => {
      if (!ativo || eventoAuthRecebido || resolvidoInicial) return;
      if (res.session) finalizar({ tipo: 'supabase', sessao: res.session });
      else finalizar({ tipo: 'sem_sessao' });
    })
    .catch(() => {
      if (!ativo || eventoAuthRecebido || resolvidoInicial) return;
      finalizar({ tipo: 'sem_sessao' });
    });

  return () => {
    ativo = false;
    clearTimeout(timer);
    data.subscription.unsubscribe();
  };
}
