-- BO1 support, starting side selection and closing lobbies.
--
-- * Veto orders move into private.veto_sequence(format), the single database
--   source of truth (mirrored by src/lib/veto/sequences.ts).
-- * lobbies.current_veto_step becomes text: step codes now depend on the
--   format, so the old BO3-only enum is dropped.
-- * veto_actions gains a "side" column for SIDE actions: the starting side of
--   the acting captain's team on the chosen map.
-- * lobbies.created_by records the creator, who may close the lobby.

-- ---------------------------------------------------------------------------
-- Veto sequences
-- ---------------------------------------------------------------------------

create or replace function private.veto_sequence(p_format public.match_format)
returns table (
  step_index integer,
  step text,
  actor_role public.lobby_member_role,
  action_type public.veto_action_type,
  side_target text
)
language sql
immutable
set search_path = ''
as $$
  select
    sequence.step_index,
    sequence.step,
    sequence.actor_role::public.lobby_member_role,
    sequence.action_type::public.veto_action_type,
    sequence.side_target
  from (
    values
      ('BO1', 1, 'A_BAN_1', 'CAPTAIN_A', 'BAN', null),
      ('BO1', 2, 'B_BAN_1', 'CAPTAIN_B', 'BAN', null),
      ('BO1', 3, 'A_BAN_2', 'CAPTAIN_A', 'BAN', null),
      ('BO1', 4, 'B_BAN_2', 'CAPTAIN_B', 'BAN', null),
      ('BO1', 5, 'A_BAN_3', 'CAPTAIN_A', 'BAN', null),
      ('BO1', 6, 'B_BAN_3', 'CAPTAIN_B', 'BAN', null),
      ('BO1', 7, 'A_SIDE_DECIDER', 'CAPTAIN_A', 'SIDE', 'DECIDER'),
      ('BO3', 1, 'A_BAN_1', 'CAPTAIN_A', 'BAN', null),
      ('BO3', 2, 'B_BAN_1', 'CAPTAIN_B', 'BAN', null),
      ('BO3', 3, 'A_PICK', 'CAPTAIN_A', 'PICK', null),
      ('BO3', 4, 'B_SIDE_1', 'CAPTAIN_B', 'SIDE', 'LAST_PICK'),
      ('BO3', 5, 'B_PICK', 'CAPTAIN_B', 'PICK', null),
      ('BO3', 6, 'A_SIDE_2', 'CAPTAIN_A', 'SIDE', 'LAST_PICK'),
      ('BO3', 7, 'A_BAN_2', 'CAPTAIN_A', 'BAN', null),
      ('BO3', 8, 'B_BAN_2', 'CAPTAIN_B', 'BAN', null)
  ) as sequence (format, step_index, step, actor_role, action_type, side_target)
  where sequence.format = p_format::text
  order by sequence.step_index;
$$;

revoke execute on function private.veto_sequence(public.match_format)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Schema changes
-- ---------------------------------------------------------------------------

drop function public.perform_veto_action(
  uuid,
  public.veto_action_type,
  text,
  bigint
);

-- The broadcast trigger's WHEN clause references current_veto_step.
drop trigger lobbies_broadcast_change on public.lobbies;

alter table public.lobbies
  alter column current_veto_step type text using current_veto_step::text,
  add constraint lobbies_current_veto_step_format_check check (
    current_veto_step is null or current_veto_step ~ '^[A-Z0-9_]{1,32}$'
  ),
  add column created_by uuid references auth.users (id) on delete set null;

drop type public.veto_step;

create trigger lobbies_broadcast_change
after update on public.lobbies
for each row
when (
  old.status is distinct from new.status
  or old.current_veto_step is distinct from new.current_veto_step
  or old.version is distinct from new.version
)
execute function private.broadcast_lobby_change();

alter table public.veto_actions
  add column side text,
  add constraint veto_actions_side_check check (
    (action_type = 'SIDE' and side in ('CT', 'T'))
    or (action_type <> 'SIDE' and side is null)
  );

grant select (side) on table public.veto_actions to authenticated;
grant select (created_by) on table public.lobbies to authenticated;

-- ---------------------------------------------------------------------------
-- Veto start uses the format's first step
-- ---------------------------------------------------------------------------

create or replace function private.start_veto_if_ready(p_lobby_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lobbies as lobby
  set
    status = 'VETO_IN_PROGRESS',
    current_veto_step = (
      select sequence.step
      from private.veto_sequence(lobby.format) as sequence
      where sequence.step_index = 1
    ),
    version = lobby.version + 1
  where lobby.id = p_lobby_id
    and lobby.status = 'WAITING'
    and exists (
      select 1
      from public.lobby_members as membership
      where membership.lobby_id = p_lobby_id
        and membership.role = 'CAPTAIN_A'
    )
    and exists (
      select 1
      from public.lobby_members as membership
      where membership.lobby_id = p_lobby_id
        and membership.role = 'CAPTAIN_B'
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- Lobby creation with a format and a recorded creator
-- ---------------------------------------------------------------------------

drop function public.create_lobby(
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  text
);

create function public.create_lobby(
  p_code text,
  p_password_hash text,
  p_match_name text,
  p_team_a_name text,
  p_team_b_name text,
  p_map_pool text[],
  p_format public.match_format,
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

  if p_format is null then
    raise exception using errcode = '22023', message = 'INVALID_FORMAT';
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
    version,
    created_by
  )
  values (
    p_code,
    p_password_hash,
    p_match_name,
    p_team_a_name,
    p_team_b_name,
    p_map_pool,
    p_format,
    'WAITING',
    null,
    0,
    creator_user_id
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
  text, text, text, text, text, text[], public.match_format, text, text
) from public, anon, authenticated;

grant execute on function public.create_lobby(
  text, text, text, text, text, text[], public.match_format, text, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- Veto actions for every format, including side choices
-- ---------------------------------------------------------------------------

create function public.perform_veto_action(
  p_lobby_id uuid,
  p_action_type public.veto_action_type,
  p_map_key text,
  p_side text,
  p_expected_version bigint
)
returns table (
  lobby_id uuid,
  sequence integer,
  action_type public.veto_action_type,
  map_key text,
  side text,
  actor_role public.lobby_member_role,
  current_veto_step text,
  status public.lobby_status,
  version bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_user_id uuid := (select auth.uid());
  current_action_count integer;
  first_action_sequence integer;
  last_action_sequence integer;
  current_lobby_status public.lobby_status;
  current_lobby_step text;
  current_lobby_version bigint;
  lobby_format public.match_format;
  lobby_map_pool text[];
  member_role public.lobby_member_role;
  expected_step text;
  expected_actor_role public.lobby_member_role;
  expected_action_type public.veto_action_type;
  expected_side_target text;
  side_target_map text;
  next_lobby_step text;
  result_lobby_status public.lobby_status;
  result_lobby_version bigint;
begin
  if caller_user_id is null then
    raise exception using errcode = '28000', message = 'AUTH_REQUIRED';
  end if;

  if p_lobby_id is null
    or p_expected_version is null
    or p_expected_version < 0 then
    raise exception using errcode = '22023', message = 'VERSION_CONFLICT';
  end if;

  if p_action_type is null then
    raise exception using errcode = '22023', message = 'WRONG_ACTION';
  end if;

  select
    lobby.status,
    lobby.current_veto_step,
    lobby.version,
    lobby.map_pool,
    lobby.format
  into
    current_lobby_status,
    current_lobby_step,
    current_lobby_version,
    lobby_map_pool,
    lobby_format
  from public.lobbies as lobby
  where lobby.id = p_lobby_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LOBBY_NOT_FOUND';
  end if;

  select membership.role
  into member_role
  from public.lobby_members as membership
  where membership.lobby_id = p_lobby_id
    and membership.user_id = caller_user_id;

  if not found then
    raise exception using errcode = '42501', message = 'NOT_LOBBY_MEMBER';
  end if;

  if member_role = 'OBSERVER' then
    raise exception using errcode = '42501', message = 'CAPTAIN_REQUIRED';
  end if;

  if current_lobby_status = 'WAITING' then
    raise exception using errcode = '55000', message = 'VETO_NOT_STARTED';
  end if;

  if current_lobby_status = 'CLOSED' then
    raise exception using errcode = '55000', message = 'LOBBY_CLOSED';
  end if;

  if current_lobby_status = 'FINISHED' then
    raise exception using errcode = '55000', message = 'VETO_ALREADY_COMPLETED';
  end if;

  if current_lobby_status <> 'VETO_IN_PROGRESS' or current_lobby_step is null then
    raise exception using errcode = '55000', message = 'VETO_STATE_INCONSISTENT';
  end if;

  if current_lobby_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  if pg_catalog.cardinality(lobby_map_pool) <> 7
    or pg_catalog.array_position(lobby_map_pool, null) is not null then
    raise exception using errcode = '55000', message = 'VETO_STATE_INCONSISTENT';
  end if;

  select
    pg_catalog.count(*),
    coalesce(pg_catalog.min(action.sequence), 0),
    coalesce(pg_catalog.max(action.sequence), 0)
  into current_action_count, first_action_sequence, last_action_sequence
  from public.veto_actions as action
  where action.lobby_id = p_lobby_id;

  if current_action_count > 0
    and (
      first_action_sequence <> 1
      or last_action_sequence <> current_action_count
    ) then
    raise exception using errcode = '55000', message = 'VETO_STATE_INCONSISTENT';
  end if;

  select
    veto_step.step,
    veto_step.actor_role,
    veto_step.action_type,
    veto_step.side_target
  into
    expected_step,
    expected_actor_role,
    expected_action_type,
    expected_side_target
  from private.veto_sequence(lobby_format) as veto_step
  where veto_step.step_index = current_action_count + 1;

  if not found or expected_step <> current_lobby_step then
    raise exception using errcode = '55000', message = 'VETO_STATE_INCONSISTENT';
  end if;

  if member_role <> expected_actor_role then
    raise exception using errcode = '42501', message = 'NOT_YOUR_TURN';
  end if;

  if p_action_type <> expected_action_type then
    raise exception using errcode = '22023', message = 'WRONG_ACTION';
  end if;

  if p_map_key is null
    or pg_catalog.array_position(lobby_map_pool, p_map_key) is null then
    raise exception using errcode = '22023', message = 'MAP_NOT_IN_POOL';
  end if;

  if p_action_type = 'SIDE' then
    if p_side is null or p_side not in ('CT', 'T') then
      raise exception using errcode = '22023', message = 'INVALID_SIDE';
    end if;

    if expected_side_target = 'LAST_PICK' then
      select action.map_key
      into side_target_map
      from public.veto_actions as action
      where action.lobby_id = p_lobby_id
        and action.action_type = 'PICK'
      order by action.sequence desc
      limit 1;
    elsif expected_side_target = 'DECIDER' then
      select pool.map_key
      into side_target_map
      from pg_catalog.unnest(lobby_map_pool) as pool (map_key)
      where not exists (
        select 1
        from public.veto_actions as action
        where action.lobby_id = p_lobby_id
          and action.action_type <> 'SIDE'
          and action.map_key = pool.map_key
      );

      if (
        select pg_catalog.count(*)
        from pg_catalog.unnest(lobby_map_pool) as pool (map_key)
        where not exists (
          select 1
          from public.veto_actions as action
          where action.lobby_id = p_lobby_id
            and action.action_type <> 'SIDE'
            and action.map_key = pool.map_key
        )
      ) <> 1 then
        raise exception using errcode = '55000', message = 'VETO_STATE_INCONSISTENT';
      end if;
    end if;

    if side_target_map is null then
      raise exception using errcode = '55000', message = 'VETO_STATE_INCONSISTENT';
    end if;

    if p_map_key <> side_target_map then
      raise exception using errcode = '22023', message = 'MAP_NOT_AVAILABLE';
    end if;
  else
    if p_side is not null then
      raise exception using errcode = '22023', message = 'INVALID_SIDE';
    end if;

    if exists (
      select 1
      from public.veto_actions as action
      where action.lobby_id = p_lobby_id
        and action.action_type <> 'SIDE'
        and action.map_key = p_map_key
    ) then
      raise exception using errcode = '23505', message = 'MAP_NOT_AVAILABLE';
    end if;
  end if;

  insert into public.veto_actions (
    lobby_id,
    sequence,
    actor_user_id,
    actor_role,
    action_type,
    map_key,
    side
  )
  values (
    p_lobby_id,
    current_action_count + 1,
    caller_user_id,
    member_role,
    p_action_type,
    p_map_key,
    case when p_action_type = 'SIDE' then p_side else null end
  );

  select coalesce(
    (
      select veto_step.step
      from private.veto_sequence(lobby_format) as veto_step
      where veto_step.step_index = current_action_count + 2
    ),
    'COMPLETED'
  )
  into next_lobby_step;

  update public.lobbies as lobby
  set
    current_veto_step = next_lobby_step,
    status = case
      when next_lobby_step = 'COMPLETED' then 'FINISHED'::public.lobby_status
      else current_lobby_status
    end,
    version = current_lobby_version + 1
  where lobby.id = p_lobby_id
  returning lobby.status, lobby.version
  into result_lobby_status, result_lobby_version;

  return query
  select
    p_lobby_id,
    current_action_count + 1,
    p_action_type,
    p_map_key,
    case when p_action_type = 'SIDE' then p_side else null end,
    member_role,
    next_lobby_step,
    result_lobby_status,
    result_lobby_version;
end;
$$;

revoke execute on function public.perform_veto_action(
  uuid, public.veto_action_type, text, text, bigint
) from public, anon, authenticated;

grant execute on function public.perform_veto_action(
  uuid, public.veto_action_type, text, text, bigint
) to authenticated;

-- ---------------------------------------------------------------------------
-- Closing a lobby
-- ---------------------------------------------------------------------------

create function public.close_lobby(p_lobby_id uuid)
returns table (status public.lobby_status, version bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_user_id uuid := (select auth.uid());
  lobby_creator uuid;
  current_lobby_status public.lobby_status;
begin
  if caller_user_id is null then
    raise exception using errcode = '28000', message = 'AUTH_REQUIRED';
  end if;

  select lobby.created_by, lobby.status
  into lobby_creator, current_lobby_status
  from public.lobbies as lobby
  where lobby.id = p_lobby_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LOBBY_NOT_FOUND';
  end if;

  if lobby_creator is distinct from caller_user_id then
    raise exception using errcode = '42501', message = 'NOT_LOBBY_CREATOR';
  end if;

  if current_lobby_status = 'CLOSED' then
    raise exception using errcode = '55000', message = 'LOBBY_CLOSED';
  end if;

  return query
  update public.lobbies as lobby
  set
    status = 'CLOSED',
    version = lobby.version + 1
  where lobby.id = p_lobby_id
  returning lobby.status, lobby.version;
end;
$$;

revoke execute on function public.close_lobby(uuid)
  from public, anon, authenticated;
grant execute on function public.close_lobby(uuid) to authenticated;
