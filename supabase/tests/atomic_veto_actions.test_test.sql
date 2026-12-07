BEGIN;
SELECT plan(11);

SELECT ok(
  to_regprocedure(
    'public.perform_veto_action(uuid, public.veto_action_type, text, text, bigint)'
  ) is not null,
  'perform_veto_action exists'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'public.perform_veto_action(uuid, public.veto_action_type, text, text, bigint)'::regprocedure
      AND prosecdef
  ),
  'perform_veto_action is security definer'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'public.perform_veto_action(uuid, public.veto_action_type, text, text, bigint)'::regprocedure
      AND proconfig && ARRAY['search_path=', 'search_path=""']
  ),
  'perform_veto_action has an empty search path'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_proc
    CROSS JOIN LATERAL aclexplode(coalesce(proacl, acldefault('f', proowner)))
    WHERE oid = 'public.perform_veto_action(uuid, public.veto_action_type, text, text, bigint)'::regprocedure
      AND grantee = 0
      AND privilege_type = 'EXECUTE'
  ),
  'PUBLIC cannot execute perform_veto_action'
);

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.perform_veto_action(uuid, public.veto_action_type, text, text, bigint)',
    'execute'
  ),
  'anon cannot execute perform_veto_action'
);

SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.perform_veto_action(uuid, public.veto_action_type, text, text, bigint)',
    'execute'
  ),
  'authenticated can execute the controlled veto RPC'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.veto_actions', 'insert'),
  'authenticated cannot insert veto actions directly'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.veto_actions', 'update'),
  'authenticated cannot update veto actions directly'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.lobbies', 'update'),
  'authenticated cannot update lobbies directly'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.lobby_members', 'update'),
  'authenticated cannot update memberships directly'
);

SELECT ok(
  NOT has_column_privilege(
    'authenticated',
    'public.lobbies',
    'password_hash',
    'select'
  ),
  'password_hash remains unavailable to authenticated users'
);

SELECT * FROM finish();
ROLLBACK;
