create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.is_lobby_member(target_lobby_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.lobby_members as membership
    where membership.lobby_id = target_lobby_id
      and membership.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_lobby_role(
  target_lobby_id uuid,
  required_role public.lobby_member_role
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.lobby_members as membership
    where membership.lobby_id = target_lobby_id
      and membership.user_id = (select auth.uid())
      and membership.role = required_role
  );
$$;

revoke execute on function private.is_lobby_member(uuid) from public, anon, authenticated;
revoke execute on function private.has_lobby_role(uuid, public.lobby_member_role)
  from public, anon, authenticated;

grant execute on function private.is_lobby_member(uuid) to authenticated;
grant execute on function private.has_lobby_role(uuid, public.lobby_member_role)
  to authenticated;

alter table public.lobbies enable row level security;
alter table public.lobby_members enable row level security;
alter table public.veto_actions enable row level security;

revoke all on table public.lobbies from public, anon, authenticated;
revoke all on table public.lobby_members from public, anon, authenticated;
revoke all on table public.veto_actions from public, anon, authenticated;

grant select (
  id,
  code,
  format,
  status,
  current_veto_step,
  version,
  created_at,
  updated_at
) on table public.lobbies to authenticated;

grant select (id, lobby_id, user_id, role, joined_at)
  on table public.lobby_members to authenticated;

grant select (
  id,
  lobby_id,
  sequence,
  actor_user_id,
  actor_role,
  action_type,
  map_key,
  created_at
) on table public.veto_actions to authenticated;

create policy lobbies_select_for_members
on public.lobbies
for select
to authenticated
using (private.is_lobby_member(id));

create policy lobby_members_select_for_members
on public.lobby_members
for select
to authenticated
using (private.is_lobby_member(lobby_id));

create policy veto_actions_select_for_members
on public.veto_actions
for select
to authenticated
using (private.is_lobby_member(lobby_id));
