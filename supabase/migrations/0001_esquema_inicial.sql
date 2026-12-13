-- =============================================================
-- Ritmo · Esquema inicial (Fase 0)
-- Rode no Supabase: SQL Editor > New query > colar > Run
-- (ou `supabase db push` se usar a CLI)
-- =============================================================

-- ---------- Tipos ----------
create type modo_dia      as enum ('padrao', 'reduzido', 'sobrevivencia');
create type nivel_energia as enum ('alta', 'media', 'baixa');
create type tipo_bloco    as enum ('treino', 'estudo', 'entrega', 'descanso');
create type versao_bloco  as enum ('completa', 'express', 'micro');
create type status_bloco  as enum ('pendente', 'concluido', 'movido', 'pulado');
create type barra_xp      as enum ('foco', 'corpo', 'consistencia');
create type origem_dado   as enum ('manual', 'chat', 'moodle', 'classroom', 'calendar', 'health');

-- ---------- Perfil ----------
create table perfis (
  id                uuid primary key references auth.users (id) on delete cascade,
  nome              text,
  fuso_horario      text not null default 'America/Sao_Paulo',
  horario_email     time default '07:30',
  email_diario      boolean not null default true,
  email_semanal     boolean not null default true,
  criado_em         timestamptz not null default now()
);

-- Cria o perfil automaticamente no primeiro login
create function public.criar_perfil_novo_usuario()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email));
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.criar_perfil_novo_usuario();

-- ---------- Rotina base ----------
create table janelas_trabalho (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  dia_semana        smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  inicio            time not null,
  fim               time not null,
  deslocamento_min  smallint not null default 0,
  dia_pesado        boolean not null default false, -- tende ao Modo Reduzido
  unique (usuario_id, dia_semana)
);

create table treinos (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  nome              text not null,
  descricao         text,
  duracao_completa  smallint not null default 60,
  duracao_express   smallint not null default 20,
  dias_semana       smallint[] not null default '{}',
  playlist_spotify  text,
  ordem             smallint not null default 0,
  criado_em         timestamptz not null default now()
);

create table materias (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  nome              text not null,
  prioridade        smallint not null default 2 check (prioridade between 1 and 3),
  origem            origem_dado not null default 'manual',
  id_externo        text,
  playlist_spotify  text,
  ultimo_estudo     date,
  criado_em         timestamptz not null default now()
);

create table entregas (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  materia_id        uuid references materias (id) on delete set null,
  titulo            text not null,
  prazo             timestamptz,
  origem            origem_dado not null default 'manual',
  id_externo        text,
  concluida         boolean not null default false,
  unique (usuario_id, origem, id_externo)
);

-- ---------- Dia a dia ----------
create table dias (
  id                  uuid primary key default gen_random_uuid(),
  usuario_id          uuid not null references auth.users (id) on delete cascade,
  data                date not null,
  modo                modo_dia not null default 'padrao',
  energia             nivel_energia,
  descanso_planejado  boolean not null default false,
  expediente_fim_real time,
  unique (usuario_id, data)
);

create table blocos (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  dia_id            uuid not null references dias (id) on delete cascade,
  tipo              tipo_bloco not null,
  versao            versao_bloco not null default 'completa',
  treino_id         uuid references treinos (id) on delete set null,
  materia_id        uuid references materias (id) on delete set null,
  entrega_id        uuid references entregas (id) on delete set null,
  titulo            text not null,
  inicio            time,
  duracao_min       smallint not null,
  status            status_bloco not null default 'pendente',
  nota              text,
  concluido_em      timestamptz
);

create table eventos_xp (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  dia_id            uuid references dias (id) on delete cascade,
  bloco_id          uuid references blocos (id) on delete set null,
  barra             barra_xp not null,
  pontos            smallint not null,
  motivo            text not null,
  criado_em         timestamptz not null default now()
);

-- ---------- Memória e integrações ----------
create table preferencias (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  texto             text not null, -- ex.: "nunca treino pesado depois das 21h"
  origem            origem_dado not null default 'chat',
  criado_em         timestamptz not null default now()
);

-- Tokens ficam só no servidor (Edge Functions com service role).
create table integracoes (
  id                uuid primary key default gen_random_uuid(),
  usuario_id        uuid not null references auth.users (id) on delete cascade,
  provedor          text not null check (provedor in ('moodle', 'classroom', 'google_calendar', 'spotify', 'health')),
  config            jsonb not null default '{}', -- ex.: url do .ics, url do Moodle
  conectado_em      timestamptz not null default now(),
  ultima_sync       timestamptz,
  unique (usuario_id, provedor)
);

create table integracoes_segredos (
  integracao_id     uuid primary key references integracoes (id) on delete cascade,
  access_token      text,
  refresh_token     text,
  expira_em         timestamptz
);

-- ---------- Índices ----------
create index on blocos (usuario_id, dia_id);
create index on entregas (usuario_id, concluida, prazo);
create index on eventos_xp (usuario_id, criado_em);

-- ---------- Segurança (RLS): cada um só vê o que é seu ----------
alter table perfis               enable row level security;
alter table janelas_trabalho     enable row level security;
alter table treinos              enable row level security;
alter table materias             enable row level security;
alter table entregas             enable row level security;
alter table dias                 enable row level security;
alter table blocos               enable row level security;
alter table eventos_xp           enable row level security;
alter table preferencias         enable row level security;
alter table integracoes          enable row level security;
alter table integracoes_segredos enable row level security; -- sem policy = só service role

create policy "dono" on perfis for all using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array[
    'janelas_trabalho', 'treinos', 'materias', 'entregas', 'dias',
    'blocos', 'eventos_xp', 'preferencias', 'integracoes'
  ] loop
    execute format(
      'create policy "dono" on %I for all using (usuario_id = auth.uid()) with check (usuario_id = auth.uid())', t
    );
  end loop;
end $$;
