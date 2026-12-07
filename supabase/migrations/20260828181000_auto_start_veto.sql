-- Start the veto automatically once both captain seats are filled.
--
-- Captains are assigned through claim_captain_invite, which already holds a
-- row lock on the lobby, so the transition below cannot race with another
-- captain claim for the same lobby.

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
    current_veto_step = 'A_BAN_1',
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

revoke execute on function private.start_veto_if_ready(uuid)
  from public, anon, authenticated;

create or replace function private.lobby_members_start_veto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role in ('CAPTAIN_A', 'CAPTAIN_B') then
    perform private.start_veto_if_ready(new.lobby_id);
  end if;

  return null;
end;
$$;

revoke execute on function private.lobby_members_start_veto()
  from public, anon, authenticated;

create trigger lobby_members_start_veto
after insert or update of role on public.lobby_members
for each row
execute function private.lobby_members_start_veto();

-- Lobbies whose captains were both seated before this migration.
select private.start_veto_if_ready(lobby.id)
from public.lobbies as lobby
where lobby.status = 'WAITING';
