-- Hosted Supabase projects no longer grant table privileges to API roles by
-- default, so every privilege the app relies on must be explicit.
--
-- The join flow (src/app/veto/[code]/actions.ts) looks up a lobby, including
-- its password hash, with the server-only service_role client before calling
-- claim_captain_invite / complete_observer_join. Grant exactly that read.
grant select (id, code, status, password_hash)
  on table public.lobbies
  to service_role;
