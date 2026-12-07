BEGIN;
SELECT plan(9);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'realtime'
      AND tablename = 'messages'
      AND policyname = 'lobby_members_receive_lobby_broadcasts'
      AND cmd = 'SELECT'
  ),
  'lobby members have a select policy on realtime messages'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'realtime'
      AND tablename = 'messages'
      AND policyname LIKE 'lobby%'
      AND cmd IN ('INSERT', 'ALL')
  ),
  'clients cannot send messages to lobby topics'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.lobbies'::regclass
      AND tgname = 'lobbies_broadcast_change'
  ),
  'lobby updates are broadcast'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.lobby_members'::regclass
      AND tgname = 'lobby_members_broadcast_change'
  ),
  'membership changes are broadcast'
);

INSERT INTO auth.users (id, email)
VALUES
  ('00000000-0000-0000-0000-0000000000d1', 'realtime-member@example.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'realtime-outsider@example.test');

INSERT INTO public.lobbies (
  id,
  code,
  password_hash,
  team_a_name,
  team_b_name,
  map_pool
)
VALUES (
  '00000000-0000-0000-0000-00000000dddd',
  'RTIME1',
  'not-a-real-hash',
  'Alpha',
  'Bravo',
  ARRAY['ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'nuke']
);

INSERT INTO public.lobby_members (lobby_id, user_id, role)
VALUES (
  '00000000-0000-0000-0000-00000000dddd',
  '00000000-0000-0000-0000-0000000000d1',
  'OBSERVER'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM realtime.messages
    WHERE topic = 'lobby:00000000-0000-0000-0000-00000000dddd'
      AND event = 'lobby_changed'
      AND private
  ),
  'joining a lobby sends a private lobby_changed message'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM realtime.messages
    WHERE topic = 'lobby:00000000-0000-0000-0000-00000000dddd'
      AND payload ? 'password_hash'
  ),
  'broadcast payloads carry no lobby secrets'
);

SET LOCAL role authenticated;
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}',
  true
);

SELECT ok(
  private.can_receive_lobby_topic('lobby:00000000-0000-0000-0000-00000000dddd'),
  'a member can receive the lobby topic'
);

SELECT ok(
  NOT private.can_receive_lobby_topic('lobby:not-a-uuid'),
  'malformed topics are rejected'
);

SELECT set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}',
  true
);

SELECT ok(
  NOT private.can_receive_lobby_topic('lobby:00000000-0000-0000-0000-00000000dddd'),
  'a non-member cannot receive the lobby topic'
);

SELECT * FROM finish();
ROLLBACK;
