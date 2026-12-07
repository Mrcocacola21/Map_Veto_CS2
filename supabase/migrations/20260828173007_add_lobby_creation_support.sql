alter table public.lobbies
  add column match_name text,
  add column team_a_name text,
  add column team_b_name text,
  add column map_pool text[];

create or replace function private.is_valid_map_pool(candidate_map_pool text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    pg_catalog.cardinality(candidate_map_pool) = 7
    and pg_catalog.array_position(candidate_map_pool, null) is null
    and not exists (
      select 1
      from pg_catalog.unnest(candidate_map_pool) as map_key
      where pg_catalog.length(pg_catalog.btrim(map_key)) = 0
    )
    and (
      select pg_catalog.count(distinct map_key)
      from pg_catalog.unnest(candidate_map_pool) as map_key
    ) = 7;
$$;

revoke execute on function private.is_valid_map_pool(text[])
  from public, anon, authenticated;

update public.lobbies
set
  team_a_name = coalesce(team_a_name, 'Team A'),
  team_b_name = coalesce(team_b_name, 'Team B'),
  map_pool = coalesce(
    map_pool,
    array['ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'nuke']::text[]
  );

alter table public.lobbies
  alter column team_a_name set not null,
  alter column team_b_name set not null,
  alter column map_pool set not null,
  add constraint lobbies_match_name_valid_check check (
    match_name is null
    or (
      match_name = btrim(match_name)
      and char_length(match_name) between 1 and 80
    )
  ),
  add constraint lobbies_team_a_name_valid_check check (
    team_a_name = btrim(team_a_name)
    and char_length(team_a_name) between 1 and 50
  ),
  add constraint lobbies_team_b_name_valid_check check (
    team_b_name = btrim(team_b_name)
    and char_length(team_b_name) between 1 and 50
  ),
  add constraint lobbies_map_pool_valid_check check (
    private.is_valid_map_pool(map_pool)
  );

create table public.lobby_captain_invites (
  id uuid primary key default gen_random_uuid(),
  lobby_id uuid not null,
  role public.lobby_member_role not null,
  token_hash text not null,
  created_at timestamptz not null default now(),
  constraint lobby_captain_invites_lobby_id_fkey
    foreign key (lobby_id)
    references public.lobbies (id)
    on delete cascade,
  constraint lobby_captain_invites_lobby_role_key unique (lobby_id, role),
  constraint lobby_captain_invites_token_hash_key unique (token_hash),
  constraint lobby_captain_invites_role_captain_check check (
    role in ('CAPTAIN_A', 'CAPTAIN_B')
  ),
  constraint lobby_captain_invites_token_hash_format_check check (
    token_hash ~ '^[a-f0-9]{64}$'
  )
);

alter table public.lobby_captain_invites enable row level security;
revoke all on table public.lobby_captain_invites from public, anon, authenticated;

revoke all on table public.lobbies from public, anon, authenticated;
grant select (
  id,
  code,
  match_name,
  team_a_name,
  team_b_name,
  map_pool,
  format,
  status,
  current_veto_step,
  version,
  created_at,
  updated_at
) on table public.lobbies to authenticated;

create or replace function public.create_lobby(
  p_code text,
  p_password_hash text,
  p_match_name text,
  p_team_a_name text,
  p_team_b_name text,
  p_map_pool text[],
  p_captain_a_token_hash text,
  p_captain_b_token_hash text
)
returns table (lobby_id uuid, lobby_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  creator_user_id uuid := (select auth.uid());
  created_lobby_id uuid;
  created_lobby_code text;
begin
  if creator_user_id is null then
    raise exception using errcode = '28000', message = 'AUTH_REQUIRED';
  end if;

  if p_password_hash !~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$' then
    raise exception using errcode = '22023', message = 'INVALID_PASSWORD_HASH';
  end if;

  if p_captain_a_token_hash = p_captain_b_token_hash then
    raise exception using errcode = '22023', message = 'DUPLICATE_INVITE_TOKEN_HASH';
  end if;

  insert into public.lobbies (
    code,
    password_hash,
    match_name,
    team_a_name,
    team_b_name,
    map_pool,
    format,
    status,
    current_veto_step,
    version
  )
  values (
    p_code,
    p_password_hash,
    p_match_name,
    p_team_a_name,
    p_team_b_name,
    p_map_pool,
    'BO3',
    'WAITING',
    null,
    0
  )
  returning id, code into created_lobby_id, created_lobby_code;

  insert into public.lobby_members (lobby_id, user_id, role)
  values (created_lobby_id, creator_user_id, 'OBSERVER');

  insert into public.lobby_captain_invites (lobby_id, role, token_hash)
  values
    (created_lobby_id, 'CAPTAIN_A', p_captain_a_token_hash),
    (created_lobby_id, 'CAPTAIN_B', p_captain_b_token_hash);

  return query select created_lobby_id, created_lobby_code;
end;
$$;

revoke execute on function public.create_lobby(
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  text
) from public, anon, authenticated;

grant execute on function public.create_lobby(
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  text
) to authenticated;
