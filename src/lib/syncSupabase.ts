import type { EventoXpLocal } from '@/lib/evolucao';
import { dataLocalISO } from '@/lib/motor';
import type { ConfigSpotify, PlaylistGerada } from '@/lib/spotify';
import { supabase, supabaseConfigurado } from '@/lib/supabase';
import type { Bloco, Dia, Entrega, JanelaTrabalho, Materia, Treino } from '@/types/dominio';

export type DadosNuvem = {
  janelas: JanelaTrabalho[];
  treinos: Treino[];
  materias: Materia[];
  entregas: Entrega[];
  preferencias: string[];
  eventosXp: EventoXpLocal[];
  diaAtual: Dia | null;
  moodleIcalUrl?: string;
  classroomIcalUrl?: string;
  spotify?: ConfigSpotify;
  playlistsGeradas?: PlaylistGerada[];
  emailResumo?: {
    ativo: boolean;
    horario: string;
    semanalDomingo: boolean;
  };
};

export type ParamsSyncNuvem = {
  usuarioId?: string;
  janelas: JanelaTrabalho[];
  treinos: Treino[];
  materias: Materia[];
  entregas: Entrega[];
  preferencias: string[];
  eventosXp: EventoXpLocal[];
  diaAtual: Dia | null;
  moodleIcalUrl: string;
  classroomIcalUrl?: string;
  spotify: ConfigSpotify;
  playlistsGeradas: PlaylistGerada[];
  emailResumo: { ativo: boolean; horario: string; semanalDomingo: boolean };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ClienteSupabase = any;

async function obterUsuarioId(
  cliente: ClienteSupabase,
  ignorarCheckConfig = false
): Promise<string | null> {
  if (!ignorarCheckConfig && !supabaseConfigurado) return null;
  const { data } = await cliente.auth.getUser();
  return data?.user?.id ?? null;
}

/** Carrega rotina completa, histórico de XP, preferências e integrações do Supabase */
export async function carregarRotinaNuvem(
  cliente: ClienteSupabase = supabase,
  opcoes?: { ignorarCheckConfig?: boolean }
): Promise<DadosNuvem | null> {
  try {
    const uid = await obterUsuarioId(cliente, opcoes?.ignorarCheckConfig);
    if (!uid) return null;

    const hoje = dataLocalISO();
    const [janRes, trnRes, matRes, entRes, prefRes, perfRes, intRes, xpRes, diaRes] =
      await Promise.all([
        cliente.from('janelas_trabalho').select('*').eq('usuario_id', uid),
        cliente.from('treinos').select('*').eq('usuario_id', uid).order('ordem'),
        cliente.from('materias').select('*').eq('usuario_id', uid),
        cliente.from('entregas').select('*').eq('usuario_id', uid),
        cliente.from('preferencias').select('texto').eq('usuario_id', uid),
        cliente
          .from('perfis')
          .select('horario_email, email_diario, email_semanal')
          .eq('id', uid)
          .maybeSingle(),
        cliente
          .from('integracoes')
          .select('provedor, config')
          .eq('usuario_id', uid)
          .in('provedor', ['moodle', 'spotify']),
        cliente
          .from('eventos_xp')
          .select('*')
          .eq('usuario_id', uid)
          .order('criado_em', { ascending: true }),
        cliente.from('dias').select('*').eq('usuario_id', uid).eq('data', hoje).maybeSingle(),
      ]);

    for (const r of [janRes, trnRes, matRes, entRes, prefRes, perfRes, intRes, xpRes, diaRes]) {
      if (r?.error) throw r.error;
    }

    const treinoPorUuid = new Map<string, string>();
    const materiaPorUuid = new Map<string, string>();
    const entregaPorUuid = new Map<string, string>();

    const janelas: JanelaTrabalho[] = (janRes.data ?? []).map(
      (j: Record<string, unknown>) => ({
        id: String(j.id),
        dia_semana: Number(j.dia_semana),
        inicio: String(j.inicio ?? '09:00').slice(0, 5),
        fim: String(j.fim ?? '18:00').slice(0, 5),
        deslocamento_min: Number(j.deslocamento_min ?? 0),
        dia_pesado: Boolean(j.dia_pesado),
      })
    );

    const treinos: Treino[] = (trnRes.data ?? []).map((t: Record<string, unknown>) => {
      const cid = String(t.cliente_id ?? t.id);
      treinoPorUuid.set(String(t.id), cid);
      return {
        id: cid,
        nome: String(t.nome),
        descricao: (t.descricao as string | null | undefined) ?? null,
        duracao_completa: Number(t.duracao_completa ?? 50),
        duracao_express: Number(t.duracao_express ?? 20),
        dias_semana: Array.isArray(t.dias_semana) ? (t.dias_semana as number[]) : [],
        playlist_spotify: (t.playlist_spotify as string | null | undefined) ?? null,
      };
    });

    const materias: Materia[] = (matRes.data ?? []).map((m: Record<string, unknown>) => {
      const cid = String(m.cliente_id ?? m.id);
      materiaPorUuid.set(String(m.id), cid);
      return {
        id: cid,
        nome: String(m.nome),
        prioridade: (Number(m.prioridade ?? 2) as 1 | 2 | 3) || 2,
        ultimo_estudo: (m.ultimo_estudo as string | null | undefined) ?? null,
      };
    });

    const entregas: Entrega[] = (entRes.data ?? []).map((e: Record<string, unknown>) => {
      const origem = String(e.origem ?? 'manual');
      const idExterno = e.id_externo ? String(e.id_externo) : undefined;
      const cid = origem === 'manual' && idExterno ? idExterno : String(e.id);
      entregaPorUuid.set(String(e.id), cid);
      const matUuid = e.materia_id ? String(e.materia_id) : null;
      return {
        id: cid,
        materia_id: matUuid ? (materiaPorUuid.get(matUuid) ?? matUuid) : null,
        titulo: String(e.titulo),
        prazo: (e.prazo as string | null | undefined) ?? null,
        concluida: Boolean(e.concluida),
        uid: origem !== 'manual' ? idExterno : undefined,
      };
    });

    const eventosXp: EventoXpLocal[] = (xpRes.data ?? []).map((ev: Record<string, unknown>) => ({
      id: String(ev.cliente_id ?? ev.id),
      data: String(ev.data ?? String(ev.criado_em ?? hoje).slice(0, 10)),
      barra: ev.barra as EventoXpLocal['barra'],
      pontos: Number(ev.pontos ?? 0),
      motivo: String(ev.motivo ?? ''),
      selo: ev.selo ? String(ev.selo) : undefined,
      duracaoMin: ev.duracao_min !== null && ev.duracao_min !== undefined ? Number(ev.duracao_min) : undefined,
      categoria: (ev.categoria as Bloco['tipo'] | null | undefined) ?? undefined,
      criadoEm: String(ev.criado_em ?? new Date().toISOString()),
    }));

    let diaAtual: Dia | null = null;
    if (diaRes.data) {
      const d = diaRes.data as Record<string, unknown>;
      const blocosRes = await cliente
        .from('blocos')
        .select('*')
        .eq('usuario_id', uid)
        .eq('dia_id', d.id);
      if (blocosRes?.error) throw blocosRes.error;
      const blocos: Bloco[] = (blocosRes.data ?? []).map((b: Record<string, unknown>) => {
        const tUuid = b.treino_id ? String(b.treino_id) : undefined;
        const mUuid = b.materia_id ? String(b.materia_id) : undefined;
        const eUuid = b.entrega_id ? String(b.entrega_id) : undefined;
        return {
          id: String(b.cliente_id ?? b.id),
          tipo: b.tipo as Bloco['tipo'],
          versao: b.versao as Bloco['versao'],
          titulo: String(b.titulo),
          inicio: b.inicio ? String(b.inicio).slice(0, 5) : null,
          duracao_min: Number(b.duracao_min ?? 0),
          status: b.status as Bloco['status'],
          nota: (b.nota as string | null | undefined) ?? null,
          treino_id: tUuid ? (treinoPorUuid.get(tUuid) ?? tUuid) : undefined,
          materia_id: mUuid ? (materiaPorUuid.get(mUuid) ?? mUuid) : undefined,
          entrega_id: eUuid ? (entregaPorUuid.get(eUuid) ?? eUuid) : undefined,
        };
      });
      diaAtual = {
        id: String(d.id),
        data: String(d.data),
        modo: d.modo as Dia['modo'],
        energia: (d.energia as Dia['energia']) ?? null,
        descanso_planejado: Boolean(d.descanso_planejado),
        expediente_fim_real: d.expediente_fim_real
          ? String(d.expediente_fim_real).slice(0, 5)
          : null,
        blocos,
      };
    }

    let moodleIcalUrl: string | undefined;
    let classroomIcalUrl: string | undefined;
    let spotify: ConfigSpotify | undefined;
    let playlistsGeradas: PlaylistGerada[] | undefined;
    for (const row of (intRes.data ?? []) as { provedor: string; config?: Record<string, unknown> }[]) {
      const cfg = row.config ?? {};
      if (row.provedor === 'moodle') {
        if (typeof cfg.moodleIcalUrl === 'string') {
          moodleIcalUrl = cfg.moodleIcalUrl;
        }
        if (typeof cfg.classroomIcalUrl === 'string') {
          classroomIcalUrl = cfg.classroomIcalUrl;
        }
      }
      if (row.provedor === 'spotify') {
        if (typeof cfg.playlistEstudo === 'string' && typeof cfg.playlistTreino === 'string') {
          spotify = {
            playlistEstudo: cfg.playlistEstudo,
            playlistTreino: cfg.playlistTreino,
            playlistTreinoLeve:
              typeof cfg.playlistTreinoLeve === 'string' ? cfg.playlistTreinoLeve : undefined,
          };
        }
        if (Array.isArray(cfg.playlistsGeradas)) {
          playlistsGeradas = cfg.playlistsGeradas as PlaylistGerada[];
        }
      }
    }

    return {
      janelas,
      treinos,
      materias,
      entregas,
      preferencias: (prefRes.data ?? []).map((p: { texto: string }) => p.texto),
      eventosXp,
      diaAtual,
      moodleIcalUrl,
      classroomIcalUrl,
      spotify,
      playlistsGeradas,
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

async function removerObsoletosPorId(
  cliente: ClienteSupabase,
  tabela: string,
  uid: string,
  chaveComparacao: (row: Record<string, unknown>) => string,
  chavesAtuais: Set<string>
) {
  const { data: existentes, error: selectErr } = await cliente
    .from(tabela)
    .select('*')
    .eq('usuario_id', uid);
  if (selectErr) throw selectErr;
  const idsParaRemover = ((existentes ?? []) as Record<string, unknown>[])
    .filter((row) => !chavesAtuais.has(chaveComparacao(row)))
    .map((row) => String(row.id));

  if (idsParaRemover.length > 0) {
    const { error: deleteErr } = await cliente
      .from(tabela)
      .delete()
      .eq('usuario_id', uid)
      .in('id', idsParaRemover);
    if (deleteErr) throw deleteErr;
  }
}

/**
 * Sincroniza todo o estado persistido do usuário com o Supabase de forma idempotente:
 * - Usa upsert por chave estável do cliente (`cliente_id` / `dia_semana` / `id_externo`)
 * - Remove itens excluídos localmente mesmo quando uma lista fica vazia
 * - Sincroniza preferências, XP, dia atual/blocos, Moodle e playlists do Spotify
 */
export async function sincronizarRotinaNuvem(
  params: ParamsSyncNuvem,
  cliente: ClienteSupabase = supabase,
  opcoes?: { ignorarCheckConfig?: boolean }
): Promise<void> {
  try {
    const uid = await obterUsuarioId(cliente, opcoes?.ignorarCheckConfig);
    if (!uid) return;
    if (params.usuarioId && params.usuarioId !== uid) return;

    // 1. Perfil / e-mail
    const perfilRes = await cliente
      .from('perfis')
      .update({
        horario_email: params.emailResumo.horario,
        email_diario: params.emailResumo.ativo,
        email_semanal: params.emailResumo.semanalDomingo,
      })
      .eq('id', uid);
    if (perfilRes?.error) throw perfilRes.error;

    // 2. Janelas de trabalho (upsert + remoção de dias excluídos)
    if (params.janelas.length > 0) {
      const janUpsert = await cliente.from('janelas_trabalho').upsert(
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
      if (janUpsert?.error) throw janUpsert.error;
    }
    await removerObsoletosPorId(
      cliente,
      'janelas_trabalho',
      uid,
      (r) => String(r.dia_semana),
      new Set(params.janelas.map((j) => String(j.dia_semana)))
    );

    // 3. Treinos (upsert por cliente_id + remoção dos excluídos)
    const uuidPorTreino = new Map<string, string>();
    if (params.treinos.length > 0) {
      const trnUpsert = await cliente
        .from('treinos')
        .upsert(
          params.treinos.map((t, idx) => ({
            usuario_id: uid,
            cliente_id: t.id,
            nome: t.nome,
            duracao_completa: t.duracao_completa,
            duracao_express: t.duracao_express,
            dias_semana: t.dias_semana,
            playlist_spotify: t.playlist_spotify ?? null,
            ordem: idx,
          })),
          { onConflict: 'usuario_id,cliente_id' }
        )
        .select('id, cliente_id');
      if (trnUpsert?.error) throw trnUpsert.error;
      for (const row of (trnUpsert?.data ?? []) as Record<string, unknown>[]) {
        if (row.cliente_id && row.id) uuidPorTreino.set(String(row.cliente_id), String(row.id));
      }
    }
    await removerObsoletosPorId(
      cliente,
      'treinos',
      uid,
      (r) => String(r.cliente_id ?? r.id),
      new Set(params.treinos.map((t) => t.id))
    );

    // 4. Matérias (upsert por cliente_id + remoção das excluídas)
    const uuidPorMateria = new Map<string, string>();
    if (params.materias.length > 0) {
      const matUpsert = await cliente
        .from('materias')
        .upsert(
          params.materias.map((m) => ({
            usuario_id: uid,
            cliente_id: m.id,
            nome: m.nome,
            prioridade: m.prioridade,
            ultimo_estudo: m.ultimo_estudo ?? null,
          })),
          { onConflict: 'usuario_id,cliente_id' }
        )
        .select('id, cliente_id');
      if (matUpsert?.error) throw matUpsert.error;
      for (const row of (matUpsert?.data ?? []) as Record<string, unknown>[]) {
        if (row.cliente_id && row.id) uuidPorMateria.set(String(row.cliente_id), String(row.id));
      }
    }
    await removerObsoletosPorId(
      cliente,
      'materias',
      uid,
      (r) => String(r.cliente_id ?? r.id),
      new Set(params.materias.map((m) => m.id))
    );

    // 5. Entregas (upsert + remoção das excluídas)
    const uuidPorEntrega = new Map<string, string>();
    if (params.entregas.length > 0) {
      const entUpsert = await cliente
        .from('entregas')
        .upsert(
          params.entregas.map((e) => ({
            usuario_id: uid,
            materia_id: e.materia_id ? (uuidPorMateria.get(e.materia_id) ?? null) : null,
            titulo: e.titulo,
            prazo: e.prazo ?? null,
            origem: e.uid ? 'moodle' : 'manual',
            id_externo: e.uid ?? e.id,
            concluida: e.concluida,
          })),
          { onConflict: 'usuario_id,origem,id_externo' }
        )
        .select('id, origem, id_externo');
      if (entUpsert?.error) throw entUpsert.error;
      for (const row of (entUpsert?.data ?? []) as Record<string, unknown>[]) {
        if (row.id_externo && row.id) {
          uuidPorEntrega.set(String(row.id_externo), String(row.id));
        }
      }
    }
    await removerObsoletosPorId(
      cliente,
      'entregas',
      uid,
      (r) => `${String(r.origem ?? 'manual')}:${String(r.id_externo ?? r.id)}`,
      new Set(params.entregas.map((e) => `${e.uid ? 'moodle' : 'manual'}:${e.uid ?? e.id}`))
    );

    // 6. Preferências e gosto musical
    const prefsUnicas = Array.from(
      new Set(params.preferencias.map((p) => p.trim()).filter(Boolean))
    );
    if (prefsUnicas.length > 0) {
      const prefUpsert = await cliente.from('preferencias').upsert(
        prefsUnicas.map((texto) => ({
          usuario_id: uid,
          texto,
          origem: 'chat',
        })),
        { onConflict: 'usuario_id,texto', ignoreDuplicates: true }
      );
      if (prefUpsert?.error) throw prefUpsert.error;
    }
    await removerObsoletosPorId(
      cliente,
      'preferencias',
      uid,
      (r) => String(r.texto ?? ''),
      new Set(prefsUnicas)
    );

    // 7. Integrações (Moodle + Spotify + playlists geradas)
    const intUpsert = await cliente.from('integracoes').upsert(
      [
        {
          usuario_id: uid,
          provedor: 'moodle',
          config: {
            moodleIcalUrl: params.moodleIcalUrl,
            classroomIcalUrl: params.classroomIcalUrl ?? '',
          },
          ultima_sync: new Date().toISOString(),
        },
        {
          usuario_id: uid,
          provedor: 'spotify',
          config: {
            ...params.spotify,
            playlistsGeradas: params.playlistsGeradas.slice(0, 20),
          },
          ultima_sync: new Date().toISOString(),
        },
      ],
      { onConflict: 'usuario_id,provedor' }
    );
    if (intUpsert?.error) throw intUpsert.error;

    // 8. Dia atual e blocos
    if (params.diaAtual) {
      const { data: diaSalvo, error: diaErr } = await cliente
        .from('dias')
        .upsert(
          {
            usuario_id: uid,
            data: params.diaAtual.data,
            modo: params.diaAtual.modo,
            energia: params.diaAtual.energia ?? null,
            descanso_planejado: params.diaAtual.descanso_planejado,
            expediente_fim_real: params.diaAtual.expediente_fim_real ?? null,
          },
          { onConflict: 'usuario_id,data' }
        )
        .select('id')
        .maybeSingle();
      if (diaErr) throw diaErr;

      const diaId = diaSalvo?.id as string | undefined;
      if (diaId) {
        if (params.diaAtual.blocos.length > 0) {
          const blocoUpsert = await cliente.from('blocos').upsert(
            params.diaAtual.blocos.map((b) => ({
              usuario_id: uid,
              dia_id: diaId,
              cliente_id: b.id,
              tipo: b.tipo,
              versao: b.versao,
              treino_id: b.treino_id ? (uuidPorTreino.get(b.treino_id) ?? null) : null,
              materia_id: b.materia_id ? (uuidPorMateria.get(b.materia_id) ?? null) : null,
              entrega_id: b.entrega_id ? (uuidPorEntrega.get(b.entrega_id) ?? null) : null,
              titulo: b.titulo,
              inicio: b.inicio ?? null,
              duracao_min: b.duracao_min,
              status: b.status,
              nota: b.nota ?? null,
              concluido_em: b.status === 'concluido' ? new Date().toISOString() : null,
            })),
            { onConflict: 'usuario_id,cliente_id' }
          );
          if (blocoUpsert?.error) throw blocoUpsert.error;
        }

        const { data: blocosNuvem, error: blSelErr } = await cliente
          .from('blocos')
          .select('id, cliente_id')
          .eq('usuario_id', uid)
          .eq('dia_id', diaId);
        if (blSelErr) throw blSelErr;
        const idsBlocosAtuais = new Set(params.diaAtual.blocos.map((b) => b.id));
        const removerBlocos = ((blocosNuvem ?? []) as { id: string; cliente_id?: string }[])
          .filter((b) => !idsBlocosAtuais.has(String(b.cliente_id ?? b.id)))
          .map((b) => b.id);
        if (removerBlocos.length > 0) {
          const blDel = await cliente
            .from('blocos')
            .delete()
            .eq('usuario_id', uid)
            .in('id', removerBlocos);
          if (blDel?.error) throw blDel.error;
        }
      }
    }

    // 9. Eventos XP (append idempotente)
    if (params.eventosXp.length > 0) {
      await cliente.from('eventos_xp').upsert(
        params.eventosXp.map((ev) => ({
          usuario_id: uid,
          cliente_id: ev.id,
          data: ev.data,
          barra: ev.barra,
          pontos: ev.pontos,
          motivo: ev.motivo,
          selo: ev.selo ?? null,
          duracao_min: ev.duracaoMin ?? null,
          categoria: ev.categoria ?? null,
          criado_em: ev.criadoEm,
        })),
        { onConflict: 'usuario_id,cliente_id', ignoreDuplicates: true }
      );
    }
  } catch {
    // Falha silenciosa: app continua 100% funcional offline
  }
}

let timerDebounce: ReturnType<typeof setTimeout> | null = null;
let ultimoPayload: ParamsSyncNuvem | null = null;
let filaSync: Promise<void> = Promise.resolve();

export function cancelarSincronizacaoNuvem(): void {
  if (timerDebounce) {
    clearTimeout(timerDebounce);
    timerDebounce = null;
  }
  ultimoPayload = null;
}

/** Agenda sincronização em nuvem com debounce e execução sequencial para evitar corridas */
export function agendarSincronizacaoNuvem(params: ParamsSyncNuvem, atrasoMs = 400): void {
  if (!supabaseConfigurado) return;
  ultimoPayload = params;
  if (timerDebounce) clearTimeout(timerDebounce);
  timerDebounce = setTimeout(() => {
    timerDebounce = null;
    const payload = ultimoPayload;
    ultimoPayload = null;
    if (!payload) return;
    filaSync = filaSync.then(() => sincronizarRotinaNuvem(payload));
  }, atrasoMs);
}
