import { supabase, supabaseConfigurado } from '@/lib/supabase';
import type { Entrega, JanelaTrabalho, Materia, Treino } from '@/types/dominio';

export type DadosNuvem = {
  janelas: JanelaTrabalho[];
  treinos: Treino[];
  materias: Materia[];
  entregas: Entrega[];
  preferencias: string[];
  emailResumo?: {
    ativo: boolean;
    horario: string;
    semanalDomingo: boolean;
  };
};

async function obterUsuarioId(): Promise<string | null> {
  if (!supabaseConfigurado) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** Carrega rotina base do Supabase quando o usuário está autenticado */
export async function carregarRotinaNuvem(): Promise<DadosNuvem | null> {
  try {
    const uid = await obterUsuarioId();
    if (!uid) return null;

    const [janRes, trnRes, matRes, entRes, prefRes, perfRes] = await Promise.all([
      supabase.from('janelas_trabalho').select('*').eq('usuario_id', uid),
      supabase.from('treinos').select('*').eq('usuario_id', uid).order('ordem'),
      supabase.from('materias').select('*').eq('usuario_id', uid),
      supabase.from('entregas').select('*').eq('usuario_id', uid),
      supabase.from('preferencias').select('texto').eq('usuario_id', uid),
      supabase
        .from('perfis')
        .select('horario_email, email_diario, email_semanal')
        .eq('id', uid)
        .maybeSingle(),
    ]);

    return {
      janelas: (janRes.data ?? []) as JanelaTrabalho[],
      treinos: (trnRes.data ?? []) as Treino[],
      materias: (matRes.data ?? []) as Materia[],
      entregas: (entRes.data ?? []) as Entrega[],
      preferencias: (prefRes.data ?? []).map((p: { texto: string }) => p.texto),
      emailResumo: perfRes.data
        ? {
            ativo: Boolean(perfRes.data.email_diario),
            horario: String(perfRes.data.horario_email ?? '07:30').slice(0, 5),
            semanalDomingo: Boolean(perfRes.data.email_semanal),
          }
        : undefined,
    };
  } catch {
    return null;
  }
}

/** Sincroniza janelas, treinos, matérias, entregas e e-mail com o Supabase em segundo plano */
export async function sincronizarRotinaNuvem(params: {
  janelas: JanelaTrabalho[];
  treinos: Treino[];
  materias: Materia[];
  entregas: Entrega[];
  emailResumo: { ativo: boolean; horario: string; semanalDomingo: boolean };
}): Promise<void> {
  try {
    const uid = await obterUsuarioId();
    if (!uid) return;

    await supabase
      .from('perfis')
      .update({
        horario_email: params.emailResumo.horario,
        email_diario: params.emailResumo.ativo,
        email_semanal: params.emailResumo.semanalDomingo,
      })
      .eq('id', uid);

    if (params.janelas.length > 0) {
      await supabase.from('janelas_trabalho').upsert(
        params.janelas.map((j) => ({
          usuario_id: uid,
          dia_semana: j.dia_semana,
          inicio: j.inicio,
          fim: j.fim,
          deslocamento_min: j.deslocamento_min,
          dia_pesado: j.dia_pesado,
        })),
        { onConflict: 'usuario_id,dia_semana' }
      );
    }

    if (params.treinos.length > 0) {
      await supabase.from('treinos').delete().eq('usuario_id', uid);
      await supabase.from('treinos').insert(
        params.treinos.map((t, idx) => ({
          usuario_id: uid,
          nome: t.nome,
          duracao_completa: t.duracao_completa,
          duracao_express: t.duracao_express,
          dias_semana: t.dias_semana,
          playlist_spotify: t.playlist_spotify ?? null,
          ordem: idx,
        }))
      );
    }

    if (params.materias.length > 0) {
      await supabase.from('materias').delete().eq('usuario_id', uid);
      await supabase.from('materias').insert(
        params.materias.map((m) => ({
          usuario_id: uid,
          nome: m.nome,
          prioridade: m.prioridade,
          ultimo_estudo: m.ultimo_estudo ?? null,
        }))
      );
    }

    if (params.entregas.length > 0) {
      await supabase.from('entregas').upsert(
        params.entregas.map((e) => ({
          usuario_id: uid,
          titulo: e.titulo,
          prazo: e.prazo ?? null,
          origem: e.uid ? 'moodle' : 'manual',
          id_externo: e.uid ?? e.id,
          concluida: e.concluida,
        })),
        { onConflict: 'usuario_id,origem,id_externo' }
      );
    }
  } catch {
    // Falha silenciosa: app continua 100% funcional offline
  }
}
