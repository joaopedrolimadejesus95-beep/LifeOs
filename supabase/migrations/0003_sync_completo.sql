-- =============================================================
-- LifeOs · Sincronização completa e idempotente (Fase 9)
-- =============================================================

-- Identificadores estáveis do cliente para upsert seguro sem duplicar ou trocar IDs
alter table treinos
  add column if not exists cliente_id text;

create unique index if not exists idx_treinos_usuario_cliente
  on treinos (usuario_id, cliente_id);

alter table materias
  add column if not exists cliente_id text;

create unique index if not exists idx_materias_usuario_cliente
  on materias (usuario_id, cliente_id);

alter table blocos
  add column if not exists cliente_id text;

create unique index if not exists idx_blocos_usuario_cliente
  on blocos (usuario_id, cliente_id);

create unique index if not exists idx_preferencias_usuario_texto
  on preferencias (usuario_id, texto);

-- Campos extras em eventos_xp para preservar selo, data local, categoria e duração na nuvem
alter table eventos_xp
  add column if not exists cliente_id text,
  add column if not exists data date,
  add column if not exists selo text,
  add column if not exists duracao_min smallint,
  add column if not exists categoria tipo_bloco;

create unique index if not exists idx_eventos_xp_usuario_cliente
  on eventos_xp (usuario_id, cliente_id);
