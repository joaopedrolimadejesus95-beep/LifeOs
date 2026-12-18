import { createClient } from 'npm:@supabase/supabase-js@^2.49.0';

export type UsuarioAutenticado = {
  id: string;
  email?: string;
};

/** Valida o JWT enviado pelo app antes de executar qualquer Edge Function */
export async function exigirUsuarioAutenticado(req: Request): Promise<UsuarioAutenticado | null> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!url || !anonKey) return null;

  const cliente = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data, error } = await cliente.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? undefined };
}
