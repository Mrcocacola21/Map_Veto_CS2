BEGIN;
SELECT plan(22);

SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.lobbies'::regclass),
  'RLS is enabled on lobbies'
);

SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.lobby_members'::regclass),
  'RLS is enabled on lobby_members'
);

SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.veto_actions'::regclass),
  'RLS is enabled on veto_actions'
);

SELECT ok(
  has_column_privilege('authenticated', 'public.lobbies', 'id', 'select'),
  'authenticated can select safe lobby columns'
);

SELECT ok(
  NOT has_column_privilege('authenticated', 'public.lobbies', 'password_hash', 'select'),
  'authenticated cannot select password_hash'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.lobbies', 'select'),
  'anon cannot select lobbies'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.lobby_members', 'select'),
  'anon cannot select lobby_members'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.veto_actions', 'select'),
  'anon cannot select veto_actions'
);

SELECT ok(
  NOT (
    has_table_privilege('authenticated', 'public.lobbies', 'insert')
    OR has_table_privilege('authenticated', 'public.lobbies', 'update')
    OR has_table_privilege('authenticated', 'public.lobbies', 'delete')
  ),
  'authenticated cannot mutate lobbies directly'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'public.lobby_members',
    'insert'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'public.lobby_members',
    'update'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'public.lobby_members',
    'delete'
  ),
  'authenticated cannot mutate lobby_members directly'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'public.veto_actions',
    'insert'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'public.veto_actions',
    'update'
  )
  AND NOT has_table_privilege(
    'authenticated',
    'public.veto_actions',
    'delete'
  ),
  'authenticated cannot mutate veto_actions directly'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'lobbies'
      AND policyname = 'lobbies_select_for_members'
  ),
  'lobbies member read policy exists'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'lobby_members'
      AND policyname = 'lobby_members_select_for_members'
  ),
  'lobby_members member read policy exists'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'veto_actions'
      AND policyname = 'veto_actions_select_for_members'
  ),
  'veto_actions member read policy exists'
);

SELECT ok(
  has_function_privilege(
    'authenticated',
    'private.is_lobby_member(uuid)',
    'execute'
  ),
  'authenticated can execute is_lobby_member for policy evaluation'
);

SELECT ok(
  NOT has_function_privilege('anon', 'private.is_lobby_member(uuid)', 'execute'),
  'anon cannot execute is_lobby_member'
);

SELECT ok(
  has_function_privilege(
    'authenticated',
    'private.has_lobby_role(uuid, public.lobby_member_role)',
    'execute'
  ),
  'authenticated can execute has_lobby_role for policy evaluation'
);

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'private.has_lobby_role(uuid, public.lobby_member_role)',
    'execute'
  ),
  'anon cannot execute has_lobby_role'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'private.is_lobby_member(uuid)'::regprocedure
      AND prosecdef
  ),
  'is_lobby_member is security definer'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'private.has_lobby_role(uuid, public.lobby_member_role)'::regprocedure
      AND prosecdef
  ),
  'has_lobby_role is security definer'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'private.is_lobby_member(uuid)'::regprocedure
      AND proconfig && ARRAY['search_path=', 'search_path=""']
  ),
  'is_lobby_member has an empty search path'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'private.has_lobby_role(uuid, public.lobby_member_role)'::regprocedure
      AND proconfig && ARRAY['search_path=', 'search_path=""']
  ),
  'has_lobby_role has an empty search path'
);

SELECT * FROM finish();
ROLLBACK;
