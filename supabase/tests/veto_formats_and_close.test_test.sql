BEGIN;
SELECT plan(24);

INSERT INTO auth.users (id, email)
VALUES
  ('00000000-0000-0000-0000-0000000000e1', 'veto-creator@example.test'),
  ('00000000-0000-0000-0000-0000000000e2', 'veto-captain-a@example.test'),
  ('00000000-0000-0000-0000-0000000000e3', 'veto-captain-b@example.test');

INSERT INTO public.lobbies (id, code, password_hash, team_a_name, team_b_name, map_pool, format, created_by)
VALUES
  (
    '00000000-0000-0000-0000-0000000b0003', 'FMTBO3', 'not-a-real-hash', 'Alpha', 'Bravo',
    ARRAY['ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'nuke'],
    'BO3', '00000000-0000-0000-0000-0000000000e1'
  ),
  (
    '00000000-0000-0000-0000-0000000b0001', 'FMTBO1', 'not-a-real-hash', 'Alpha', 'Bravo',
    ARRAY['ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'nuke'],
    'BO1', '00000000-0000-0000-0000-0000000000e1'
  );

INSERT INTO public.lobby_members (lobby_id, user_id, role)
SELECT lobby_id, user_id, role::public.lobby_member_role
FROM (
  VALUES
    ('00000000-0000-0000-0000-0000000b0003'::uuid, '00000000-0000-0000-0000-0000000000e1'::uuid, 'OBSERVER'),
    ('00000000-0000-0000-0000-0000000b0003', '00000000-0000-0000-0000-0000000000e2', 'CAPTAIN_A'),
    ('00000000-0000-0000-0000-0000000b0003', '00000000-0000-0000-0000-0000000000e3', 'CAPTAIN_B'),
    ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-0000000000e1', 'OBSERVER'),
    ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-0000000000e2', 'CAPTAIN_A'),
    ('00000000-0000-0000-0000-0000000b0001', '00000000-0000-0000-0000-0000000000e3', 'CAPTAIN_B')
) AS member (lobby_id, user_id, role);

SELECT is(
  (SELECT current_veto_step FROM public.lobbies WHERE code = 'FMTBO1'),
  'A_BAN_1',
  'BO1 veto starts at the first ban'
);

-- Runs one veto action as the given user and returns the next step.
CREATE FUNCTION pg_temp.act(
  p_user uuid,
  p_lobby uuid,
  p_type public.veto_action_type,
  p_map text,
  p_side text
)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  next_step text;
BEGIN
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated')::text,
    true
  );
  SET LOCAL role authenticated;

  SELECT result.current_veto_step
  INTO next_step
  FROM public.perform_veto_action(
    p_lobby,
    p_type,
    p_map,
    p_side,
    (SELECT version FROM public.lobbies WHERE id = p_lobby)
  ) AS result;

  RESET role;
  RETURN next_step;
END;
$$;

-- Returns the error message of one veto action, or NULL when it succeeds.
CREATE FUNCTION pg_temp.act_error(
  p_user uuid,
  p_lobby uuid,
  p_type public.veto_action_type,
  p_map text,
  p_side text
)
RETURNS text
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_temp.act(p_user, p_lobby, p_type, p_map, p_side);
  RETURN NULL;
EXCEPTION
  WHEN others THEN
    RESET role;
    RETURN SQLERRM;
END;
$$;

GRANT EXECUTE ON FUNCTION pg_temp.act(uuid, uuid, public.veto_action_type, text, text) TO authenticated;

-- ---------------------------------------------------------------- BO3 ----

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'BAN', 'ancient', NULL),
  'NOT_YOUR_TURN',
  'captain B cannot open the BO3 veto'
);

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000b0003', 'BAN', 'ancient', NULL),
  'CAPTAIN_REQUIRED',
  'observers cannot act'
);

SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0003', 'BAN', 'anubis', NULL), 'B_BAN_1', 'A bans');
SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'BAN', 'dust2', NULL), 'A_PICK', 'B bans');
SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0003', 'PICK', 'mirage', NULL), 'B_SIDE_1', 'A picks map 1');

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'SIDE', 'nuke', 'CT'),
  'MAP_NOT_AVAILABLE',
  'side must target the map just picked'
);

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'SIDE', 'mirage', 'X'),
  'INVALID_SIDE',
  'side must be CT or T'
);

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'PICK', 'nuke', NULL),
  'WRONG_ACTION',
  'B must choose a side before picking'
);

SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'SIDE', 'mirage', 'CT'), 'B_PICK', 'B chooses CT on map 1');

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'PICK', 'mirage', NULL),
  'MAP_NOT_AVAILABLE',
  'a picked map cannot be picked again'
);

SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'PICK', 'nuke', NULL), 'A_SIDE_2', 'B picks map 2');
SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0003', 'SIDE', 'nuke', 'T'), 'A_BAN_2', 'A chooses T on map 2');
SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0003', 'BAN', 'cache', NULL), 'B_BAN_2', 'A bans again');
SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0003', 'BAN', 'inferno', NULL), 'COMPLETED', 'B bans last');

SELECT is(
  (SELECT status FROM public.lobbies WHERE code = 'FMTBO3'),
  'FINISHED'::public.lobby_status,
  'BO3 lobby finishes after eight actions'
);

SELECT is(
  (SELECT array_agg(side ORDER BY sequence) FILTER (WHERE action_type = 'SIDE') FROM public.veto_actions WHERE lobby_id = '00000000-0000-0000-0000-0000000b0003'),
  ARRAY['CT', 'T'],
  'BO3 stores both side choices'
);

-- ---------------------------------------------------------------- BO1 ----

SELECT is(pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0001', 'BAN', 'anubis', NULL), 'B_BAN_1', 'BO1 ban 1');
SELECT pg_temp.act('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0001', 'BAN', 'dust2', NULL);
SELECT pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0001', 'BAN', 'mirage', NULL);
SELECT pg_temp.act('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0001', 'BAN', 'nuke', NULL);
SELECT pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0001', 'BAN', 'cache', NULL);

SELECT is(
  pg_temp.act('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000b0001', 'BAN', 'inferno', NULL),
  'A_SIDE_DECIDER',
  'after six bans A chooses a side'
);

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0001', 'SIDE', 'inferno', 'CT'),
  'MAP_NOT_AVAILABLE',
  'BO1 side must target the remaining map'
);

SELECT is(
  pg_temp.act('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0001', 'SIDE', 'ancient', 'T'),
  'COMPLETED',
  'BO1 completes once A chooses a side on the last map'
);

-- -------------------------------------------------------------- Close ----

SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
SET LOCAL role authenticated;
SELECT throws_ok(
  $$SELECT * FROM public.close_lobby('00000000-0000-0000-0000-0000000b0001')$$,
  'NOT_LOBBY_CREATOR',
  'captains cannot close a lobby'
);

SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
SELECT is(
  (SELECT status FROM public.close_lobby('00000000-0000-0000-0000-0000000b0001')),
  'CLOSED'::public.lobby_status,
  'the creator can close the lobby'
);
RESET role;

SELECT is(
  pg_temp.act_error('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000b0001', 'BAN', 'ancient', NULL),
  'LOBBY_CLOSED',
  'closed lobbies reject veto actions'
);

SELECT * FROM finish();
ROLLBACK;
