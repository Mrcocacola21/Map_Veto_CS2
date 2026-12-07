BEGIN;
SELECT plan(7);

INSERT INTO auth.users (id, email)
VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'auto-start-a@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'auto-start-b@example.test'),
  ('00000000-0000-0000-0000-0000000000c1', 'auto-start-o@example.test');

INSERT INTO public.lobbies (
  id,
  code,
  password_hash,
  team_a_name,
  team_b_name,
  map_pool
)
VALUES (
  '00000000-0000-0000-0000-00000000aaaa',
  'AUTO01',
  'not-a-real-hash',
  'Alpha',
  'Bravo',
  ARRAY['ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'nuke']
);

SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'private.start_veto_if_ready(uuid)',
    'execute'
  ),
  'authenticated cannot start a veto directly'
);

INSERT INTO public.lobby_members (lobby_id, user_id, role)
VALUES (
  '00000000-0000-0000-0000-00000000aaaa',
  '00000000-0000-0000-0000-0000000000c1',
  'OBSERVER'
);

INSERT INTO public.lobby_members (lobby_id, user_id, role)
VALUES (
  '00000000-0000-0000-0000-00000000aaaa',
  '00000000-0000-0000-0000-0000000000a1',
  'CAPTAIN_A'
);

SELECT is(
  (SELECT status FROM public.lobbies WHERE code = 'AUTO01'),
  'WAITING'::public.lobby_status,
  'lobby keeps waiting with only one captain'
);

SELECT is(
  (SELECT current_veto_step FROM public.lobbies WHERE code = 'AUTO01'),
  NULL::public.veto_step,
  'no veto step before both captains join'
);

-- The observer is promoted to captain B, as claim_captain_invite does.
UPDATE public.lobby_members
SET role = 'CAPTAIN_B'
WHERE lobby_id = '00000000-0000-0000-0000-00000000aaaa'
  AND user_id = '00000000-0000-0000-0000-0000000000c1';

SELECT is(
  (SELECT status FROM public.lobbies WHERE code = 'AUTO01'),
  'VETO_IN_PROGRESS'::public.lobby_status,
  'veto starts once both captain seats are filled'
);

SELECT is(
  (SELECT current_veto_step FROM public.lobbies WHERE code = 'AUTO01'),
  'A_BAN_1'::public.veto_step,
  'veto starts at the first ban'
);

SELECT is(
  (SELECT version FROM public.lobbies WHERE code = 'AUTO01'),
  1::bigint,
  'starting the veto bumps the version once'
);

INSERT INTO public.lobby_members (lobby_id, user_id, role)
VALUES (
  '00000000-0000-0000-0000-00000000aaaa',
  '00000000-0000-0000-0000-0000000000b1',
  'OBSERVER'
);

SELECT is(
  (SELECT version FROM public.lobbies WHERE code = 'AUTO01'),
  1::bigint,
  'later observers do not restart the veto'
);

SELECT * FROM finish();
ROLLBACK;
