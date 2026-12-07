create or replace function public.complete_lobby_join(
  p_lobby_id uuid,
  p_user_id uuid,
  p_requested_role public.lobby_member_role
)
returns public.lobby_member_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_membership_role public.lobby_member_role;
  lobby_status public.lobby_status;
begin
  if p_lobby_id is null or p_user_id is null then
    raise exception using errcode = '22023', message = 'INVALID_JOIN_INPUT';
  end if;

  if p_requested_role not in ('OBSERVER', 'CAPTAIN_A', 'CAPTAIN_B') then
    raise exception using errcode = '22023', message = 'INVALID_JOIN_ROLE';
  end if;

  select lobby.status
  into lobby_status
  from public.lobbies as lobby
  where lobby.id = p_lobby_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LOBBY_NOT_FOUND';
  end if;

  if lobby_status = 'CLOSED' then
    raise exception using errcode = '55000', message = 'LOBBY_CLOSED';
  end if;

  select membership.role
  into existing_membership_role
  from public.lobby_members as membership
  where membership.lobby_id = p_lobby_id
    and membership.user_id = p_user_id
  for update;

  if found then
    if p_requested_role = 'OBSERVER'
      or existing_membership_role = p_requested_role then
      return existing_membership_role;
    end if;

    if existing_membership_role <> 'OBSERVER' then
      raise exception using
        errcode = '23514',
        message = 'ALREADY_ASSIGNED_CAPTAIN_ROLE';
    end if;

    begin
      update public.lobby_members
      set role = p_requested_role
      where lobby_id = p_lobby_id
        and user_id = p_user_id;
    exception
      when unique_violation then
        raise exception using errcode = '23505', message = 'CAPTAIN_SLOT_OCCUPIED';
    end;

    return p_requested_role;
  end if;

  if p_requested_role = 'OBSERVER' then
    insert into public.lobby_members (lobby_id, user_id, role)
    values (p_lobby_id, p_user_id, 'OBSERVER');

    return 'OBSERVER';
  end if;

  begin
    insert into public.lobby_members (lobby_id, user_id, role)
    values (p_lobby_id, p_user_id, p_requested_role);
  exception
    when unique_violation then
      raise exception using errcode = '23505', message = 'CAPTAIN_SLOT_OCCUPIED';
  end;

  return p_requested_role;
end;
$$;

revoke execute on function public.complete_lobby_join(
  uuid,
  uuid,
  public.lobby_member_role
) from public, anon, authenticated;

grant execute on function public.complete_lobby_join(
  uuid,
  uuid,
  public.lobby_member_role
) to service_role;
