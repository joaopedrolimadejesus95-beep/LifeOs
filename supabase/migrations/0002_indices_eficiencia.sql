-- =============================================================
-- LifeOs · Índices de eficiência e resumo agregado (Fase 8)
-- =============================================================

create index if not exists idx_dias_usuario_data
  on dias (usuario_id, data desc);

create index if not exists idx_blocos_usuario_status
  on blocos (usuario_id, status);

create index if not exists idx_treinos_usuario_ordem
  on treinos (usuario_id, ordem);

create index if not exists idx_materias_usuario_rotacao
  on materias (usuario_id, prioridade desc, ultimo_estudo asc nulls first);

create index if not exists idx_janelas_usuario_dia
  on janelas_trabalho (usuario_id, dia_semana);

-- Retorna XP total por barra do usuário autenticado em 1 única consulta
create or replace function public.resumo_xp_usuario()
returns table (barra barra_xp, total bigint)
language sql
stable
security invoker
as $$
  select e.barra, coalesce(sum(e.pontos), 0)::bigint as total
  from public.eventos_xp e
  where e.usuario_id = auth.uid()
  group by e.barra;
$$;
