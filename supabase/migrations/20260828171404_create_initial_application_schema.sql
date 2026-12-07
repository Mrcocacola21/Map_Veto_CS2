create type public.lobby_status as enum (
  'WAITING',
  'VETO_IN_PROGRESS',
  'FINISHED',
  'CLOSED'
);

create type public.lobby_member_role as enum (
  'CAPTAIN_A',
  'CAPTAIN_B',
  'OBSERVER'
);

create type public.match_format as enum ('BO3');

create type public.veto_step as enum (
  'A_BAN_1',
  'B_BAN_1',
  'A_PICK',
  'B_PICK',
  'A_BAN_2',
  'B_BAN_2',
  'COMPLETED'
);

create type public.veto_action_type as enum ('BAN', 'PICK');

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.lobbies (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  password_hash text not null,
  format public.match_format not null default 'BO3',
  status public.lobby_status not null default 'WAITING',
  current_veto_step public.veto_step,
  version bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lobbies_code_key unique (code),
  constraint lobbies_code_format_check check (code ~ '^[A-Z0-9]{6}$'),
  constraint lobbies_version_nonnegative_check check (version >= 0)
);

create table public.lobby_members (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null,
  user_id uuid not null,
  role public.lobby_member_role not null,
  joined_at timestamptz not null default now(),
  constraint lobby_members_lobby_id_fkey
    foreign key (lobby_id)
    references public.lobbies (id)
    on delete cascade,
  constraint lobby_members_user_id_fkey
    foreign key (user_id)
    references auth.users (id)
    on delete cascade,
  constraint lobby_members_lobby_user_key unique (lobby_id, user_id)
);

create table public.veto_actions (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null,
  sequence integer not null,
  actor_user_id uuid not null,
  actor_role public.lobby_member_role not null,
  action_type public.veto_action_type not null,
  map_key text not null,
  created_at timestamptz not null default now(),
  constraint veto_actions_lobby_id_fkey
    foreign key (lobby_id)
    references public.lobbies (id)
    on delete cascade,
  constraint veto_actions_actor_user_id_fkey
    foreign key (actor_user_id)
    references auth.users (id)
    on delete cascade,
  constraint veto_actions_lobby_sequence_key unique (lobby_id, sequence),
  constraint veto_actions_sequence_positive_check check (sequence > 0),
  constraint veto_actions_actor_role_captain_check check (
    actor_role in ('CAPTAIN_A', 'CAPTAIN_B')
  ),
  constraint veto_actions_map_key_not_blank_check check (length(btrim(map_key)) > 0)
);

create index lobby_members_user_id_idx on public.lobby_members (user_id);

create unique index lobby_members_one_captain_a_idx
  on public.lobby_members (lobby_id)
  where role = 'CAPTAIN_A';

create unique index lobby_members_one_captain_b_idx
  on public.lobby_members (lobby_id)
  where role = 'CAPTAIN_B';

create trigger lobbies_set_updated_at
before update on public.lobbies
for each row
execute function public.set_updated_at();
