alter table public.lobby_captain_invites
  add column claimed_by uuid references auth.users (id),
  add column claimed_at timestamptz;

alter table public.lobby_captain_invites
  alter column token_hash drop not null,
  drop constraint lobby_captain_invites_token_hash_key;

-- Phase 5 could have assigned a captain before invitation lifecycle data
-- existed. Those seats are unambiguous because each lobby can have only one
-- member for each captain role, so preserve them as consumed invitations.
update public.lobby_captain_invites as invite
set
  claimed_by = membership.user_id,
  claimed_at = now(),
  token_hash = null
from public.lobby_members as membership
where membership.lobby_id = invite.lobby_id
  and membership.role = invite.role
  and membership.role in ('CAPTAIN_A', 'CAPTAIN_B');

alter table public.lobby_captain_invites
  add constraint lobby_captain_invites_lifecycle_check check (
    (
      token_hash is not null
      and claimed_by is null
      and claimed_at is null
    )
    or (
      token_hash is null
      and claimed_by is not null
      and claimed_at is not null
    )
  );

create unique index lobby_captain_invites_active_token_hash_key
  on public.lobby_captain_invites (token_hash)
  where token_hash is not null;

drop function public.complete_lobby_join(
  uuid,
  uuid,
  public.lobby_member_role
);

create function public.complete_observer_join(
  p_lobby_id uuid,
  p_user_id uuid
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
    return existing_membership_role;
  end if;

  insert into public.lobby_members (lobby_id, user_id, role)
  values (p_lobby_id, p_user_id, 'OBSERVER');

  return 'OBSERVER';
end;
$$;

create function public.claim_captain_invite(
  p_lobby_id uuid,
  p_user_id uuid,
  p_requested_role public.lobby_member_role,
  p_presented_token_hash text
)
returns public.lobby_member_role
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_membership_role public.lobby_member_role;
  invite_claimed_by uuid;
  invite_token_hash text;
  lobby_status public.lobby_status;
begin
  if p_lobby_id is null
    or p_user_id is null
    or p_presented_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception using errcode = '22023', message = 'INVALID_CAPTAIN_TOKEN';
  end if;

  if p_requested_role not in ('CAPTAIN_A', 'CAPTAIN_B') then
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

  select invite.token_hash, invite.claimed_by
  into invite_token_hash, invite_claimed_by
  from public.lobby_captain_invites as invite
  where invite.lobby_id = p_lobby_id
    and invite.role = p_requested_role
  for update;

  if not found then
    raise exception using errcode = '22023', message = 'INVALID_CAPTAIN_TOKEN';
  end if;

  select membership.role
  into existing_membership_role
  from public.lobby_members as membership
  where membership.lobby_id = p_lobby_id
    and membership.user_id = p_user_id
  for update;

  if found
    and existing_membership_role <> 'OBSERVER'
    and existing_membership_role <> p_requested_role then
    raise exception using
      errcode = '23514',
      message = 'ALREADY_ASSIGNED_CAPTAIN_ROLE';
  end if;

  if invite_claimed_by is not null then
    if found
      and invite_claimed_by = p_user_id
      and existing_membership_role = p_requested_role then
      return existing_membership_role;
    end if;

    raise exception using
      errcode = '55000',
      message = 'CAPTAIN_INVITE_ALREADY_CLAIMED';
  end if;

  if invite_token_hash is distinct from p_presented_token_hash then
    raise exception using errcode = '22023', message = 'INVALID_CAPTAIN_TOKEN';
  end if;

  if found and existing_membership_role = p_requested_role then
    return existing_membership_role;
  end if;

  begin
    if found then
      update public.lobby_members
      set role = p_requested_role
      where lobby_id = p_lobby_id
        and user_id = p_user_id;
    else
      insert into public.lobby_members (lobby_id, user_id, role)
      values (p_lobby_id, p_user_id, p_requested_role);
    end if;
  exception
    when unique_violation then
      raise exception using errcode = '23505', message = 'CAPTAIN_SLOT_OCCUPIED';
  end;

  update public.lobby_captain_invites
  set
    claimed_by = p_user_id,
    claimed_at = now(),
    token_hash = null
  where lobby_id = p_lobby_id
    and role = p_requested_role;

  return p_requested_role;
end;
$$;

revoke execute on function public.complete_observer_join(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.claim_captain_invite(
  uuid,
  uuid,
  public.lobby_member_role,
  text
) from public, anon, authenticated;

grant execute on function public.complete_observer_join(uuid, uuid)
  to service_role;
grant execute on function public.claim_captain_invite(
  uuid,
  uuid,
  public.lobby_member_role,
  text
) to service_role;
