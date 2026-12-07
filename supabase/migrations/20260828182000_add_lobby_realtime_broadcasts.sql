-- Realtime lobby updates through private Broadcast channels.
--
-- Every relevant change sends a small "lobby_changed" message to the private
-- topic "lobby:<lobby id>". The payload carries no lobby data: clients refetch
-- through the regular RLS-protected queries. Only lobby members may receive
-- messages for a topic, and no client may send to it.

create or replace function private.lobby_topic(p_lobby_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'lobby:' || p_lobby_id::text;
$$;

revoke execute on function private.lobby_topic(uuid)
  from public, anon, authenticated;

create or replace function private.can_receive_lobby_topic(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_topic is null
    or p_topic !~ '^lobby:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  return private.is_lobby_member(pg_catalog.substr(p_topic, 7)::uuid);
end;
$$;

revoke execute on function private.can_receive_lobby_topic(text)
  from public, anon, authenticated;
grant execute on function private.can_receive_lobby_topic(text)
  to authenticated;

create or replace function private.broadcast_lobby_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_lobby_id uuid;
begin
  if tg_table_name = 'lobbies' then
    target_lobby_id := new.id;
  else
    target_lobby_id := new.lobby_id;
  end if;

  perform realtime.send(
    pg_catalog.jsonb_build_object('source', tg_table_name),
    'lobby_changed',
    private.lobby_topic(target_lobby_id),
    true
  );

  return null;
end;
$$;

revoke execute on function private.broadcast_lobby_change()
  from public, anon, authenticated;

-- Status, step and version changes (veto start, every veto action).
create trigger lobbies_broadcast_change
after update on public.lobbies
for each row
when (
  old.status is distinct from new.status
  or old.current_veto_step is distinct from new.current_veto_step
  or old.version is distinct from new.version
)
execute function private.broadcast_lobby_change();

-- Captain seats filling up while the lobby is still waiting.
create trigger lobby_members_broadcast_change
after insert or update of role on public.lobby_members
for each row
execute function private.broadcast_lobby_change();

create policy lobby_members_receive_lobby_broadcasts
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and private.can_receive_lobby_topic((select realtime.topic()))
);
