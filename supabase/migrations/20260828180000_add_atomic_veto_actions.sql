create function public.perform_veto_action(
  p_lobby_id uuid,
  p_action_type public.veto_action_type,
  p_map_key text,
  p_expected_version bigint
)
returns table (
  lobby_id uuid,
  sequence integer,
  action_type public.veto_action_type,
  map_key text,
  actor_role public.lobby_member_role,
  current_veto_step public.veto_step,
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
  current_lobby_status public.lobby_status;
  current_lobby_step public.veto_step;
  current_lobby_version bigint;
  expected_action_count integer;
  expected_actor_role public.lobby_member_role;
  expected_action_type public.veto_action_type;
  member_role public.lobby_member_role;
  last_action_sequence integer;
  next_lobby_step public.veto_step;
  result_lobby_status public.lobby_status;
  result_lobby_version bigint;
  lobby_map_pool text[];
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

  select lobby.status, lobby.current_veto_step, lobby.version, lobby.map_pool
  into current_lobby_status, current_lobby_step, current_lobby_version, lobby_map_pool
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

  case current_lobby_step
    when 'A_BAN_1' then
      expected_action_count := 0;
      expected_actor_role := 'CAPTAIN_A';
      expected_action_type := 'BAN';
      next_lobby_step := 'B_BAN_1';
    when 'B_BAN_1' then
      expected_action_count := 1;
      expected_actor_role := 'CAPTAIN_B';
      expected_action_type := 'BAN';
      next_lobby_step := 'A_PICK';
    when 'A_PICK' then
      expected_action_count := 2;
      expected_actor_role := 'CAPTAIN_A';
      expected_action_type := 'PICK';
      next_lobby_step := 'B_PICK';
    when 'B_PICK' then
      expected_action_count := 3;
      expected_actor_role := 'CAPTAIN_B';
      expected_action_type := 'PICK';
      next_lobby_step := 'A_BAN_2';
    when 'A_BAN_2' then
      expected_action_count := 4;
      expected_actor_role := 'CAPTAIN_A';
      expected_action_type := 'BAN';
      next_lobby_step := 'B_BAN_2';
    when 'B_BAN_2' then
      expected_action_count := 5;
      expected_actor_role := 'CAPTAIN_B';
      expected_action_type := 'BAN';
      next_lobby_step := 'COMPLETED';
    when 'COMPLETED' then
      raise exception using errcode = '55000', message = 'VETO_ALREADY_COMPLETED';
    else
      raise exception using errcode = '55000', message = 'VETO_STATE_INCONSISTENT';
  end case;

  if current_action_count <> expected_action_count
    or (
      current_action_count > 0
      and (
        first_action_sequence <> 1
        or last_action_sequence <> current_action_count
      )
    ) then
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

  if exists (
    select 1
    from public.veto_actions as action
    where action.lobby_id = p_lobby_id
      and action.map_key = p_map_key
  ) then
    raise exception using errcode = '23505', message = 'MAP_NOT_AVAILABLE';
  end if;

  insert into public.veto_actions (
    lobby_id,
    sequence,
    actor_user_id,
    actor_role,
    action_type,
    map_key
  )
  values (
    p_lobby_id,
    current_action_count + 1,
    caller_user_id,
    member_role,
    p_action_type,
    p_map_key
  );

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
    member_role,
    next_lobby_step,
    result_lobby_status,
    result_lobby_version;
end;
$$;

revoke execute on function public.perform_veto_action(
  uuid,
  public.veto_action_type,
  text,
  bigint
) from public, anon, authenticated;

grant execute on function public.perform_veto_action(
  uuid,
  public.veto_action_type,
  text,
  bigint
) to authenticated;
