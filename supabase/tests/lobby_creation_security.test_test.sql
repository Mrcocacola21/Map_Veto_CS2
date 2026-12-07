BEGIN;
SELECT plan(22);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lobbies'
      AND column_name = 'match_name'
  ),
  'lobbies has match_name'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lobbies'
      AND column_name = 'team_a_name'
  ),
  'lobbies has team_a_name'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lobbies'
      AND column_name = 'team_b_name'
  ),
  'lobbies has team_b_name'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lobbies'
      AND column_name = 'map_pool'
  ),
  'lobbies has map_pool'
);

SELECT ok(
  to_regclass('public.lobby_captain_invites') is not null,
  'lobby_captain_invites exists'
);

SELECT ok(
  (
    SELECT relrowsecurity
    FROM pg_class
    WHERE oid = 'public.lobby_captain_invites'::regclass
  ),
  'RLS is enabled on lobby_captain_invites'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'public.lobby_captain_invites',
    'select'
  ),
  'authenticated cannot read captain invite hashes'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.lobby_captain_invites', 'select'),
  'anon cannot read captain invite hashes'
);

SELECT ok(
  NOT (
    has_table_privilege('authenticated', 'public.lobby_captain_invites', 'insert')
    OR has_table_privilege(
      'authenticated',
      'public.lobby_captain_invites',
      'update'
    )
    OR has_table_privilege(
      'authenticated',
      'public.lobby_captain_invites',
      'delete'
    )
  ),
  'authenticated cannot mutate captain invites directly'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'lobby_captain_invites_role_captain_check'
  ),
  'captain invite roles are constrained'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'lobby_captain_invites_lobby_role_key'
  ),
  'each captain seat has one invite per lobby'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'lobby_captain_invites'
      AND indexname = 'lobby_captain_invites_active_token_hash_key'
  ),
  'active captain token hashes are unique'
);

SELECT ok(
  to_regprocedure(
    'public.create_lobby(text, text, text, text, text, text[], public.match_format, text, text)'
  ) is not null,
  'create_lobby RPC exists'
);

SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.create_lobby(text, text, text, text, text, text[], public.match_format, text, text)',
    'execute'
  ),
  'authenticated can execute create_lobby'
);

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.create_lobby(text, text, text, text, text, text[], public.match_format, text, text)',
    'execute'
  ),
  'anon cannot execute create_lobby'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_proc
    CROSS JOIN LATERAL aclexplode(coalesce(proacl, acldefault('f', proowner)))
    WHERE oid = 'public.create_lobby(text, text, text, text, text, text[], public.match_format, text, text)'::regprocedure
      AND grantee = 0
      AND privilege_type = 'EXECUTE'
  ),
  'PUBLIC cannot execute create_lobby'
);

SELECT ok(
  has_column_privilege('authenticated', 'public.lobbies', 'match_name', 'select'),
  'authenticated can select match_name'
);

SELECT ok(
  has_column_privilege('authenticated', 'public.lobbies', 'team_a_name', 'select'),
  'authenticated can select team_a_name'
);

SELECT ok(
  has_column_privilege('authenticated', 'public.lobbies', 'team_b_name', 'select'),
  'authenticated can select team_b_name'
);

SELECT ok(
  has_column_privilege('authenticated', 'public.lobbies', 'map_pool', 'select'),
  'authenticated can select map_pool'
);

SELECT ok(
  NOT has_column_privilege(
    'authenticated',
    'public.lobbies',
    'password_hash',
    'select'
  ),
  'password_hash remains unreadable'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'lobbies_map_pool_valid_check'
  ),
  'map pools have structural validation'
);

SELECT * FROM finish();
ROLLBACK;
