BEGIN;
SELECT plan(28);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lobby_captain_invites'
      AND column_name = 'claimed_by'
  ),
  'lobby_captain_invites has claimed_by'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lobby_captain_invites'
      AND column_name = 'claimed_at'
  ),
  'lobby_captain_invites has claimed_at'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.lobby_captain_invites'::regclass
      AND contype = 'f'
      AND confrelid = 'auth.users'::regclass
      AND pg_get_constraintdef(oid) like '%claimed_by%'
  ),
  'claimed_by references auth.users'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.lobby_captain_invites'::regclass
      AND conname = 'lobby_captain_invites_lifecycle_check'
      AND contype = 'c'
  ),
  'invite lifecycle consistency constraint exists'
);

SELECT ok(
  (
    SELECT pg_get_constraintdef(oid)
    FROM pg_constraint
    WHERE conrelid = 'public.lobby_captain_invites'::regclass
      AND conname = 'lobby_captain_invites_lifecycle_check'
  ) like '%token_hash IS NOT NULL%',
  'unclaimed invitations require a token hash'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'lobby_captain_invites'
      AND column_name = 'token_hash'
      AND is_nullable = 'YES'
  ),
  'claimed invitations can clear token_hash'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'lobby_captain_invites'
      AND indexname = 'lobby_captain_invites_active_token_hash_key'
      AND indexdef like '%WHERE (token_hash IS NOT NULL)%'
  ),
  'unclaimed token hashes are uniquely indexed'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.lobby_captain_invites'::regclass
      AND conname = 'lobby_captain_invites_lobby_role_key'
  ),
  'each lobby has one invitation lifecycle row per captain seat'
);

SELECT ok(
  (
    SELECT relrowsecurity
    FROM pg_class
    WHERE oid = 'public.lobby_captain_invites'::regclass
  ),
  'RLS remains enabled on lobby_captain_invites'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'public.lobby_captain_invites',
    'select'
  ),
  'authenticated cannot read captain invitation data'
);

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'public.lobby_captain_invites',
    'update'
  ),
  'authenticated cannot update captain invitations'
);

SELECT ok(
  to_regprocedure(
    'public.claim_captain_invite(uuid, uuid, public.lobby_member_role, text)'
  ) is not null,
  'claim_captain_invite exists'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'public.claim_captain_invite(uuid, uuid, public.lobby_member_role, text)'::regprocedure
      AND prosecdef
  ),
  'claim_captain_invite is security definer'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = 'public.claim_captain_invite(uuid, uuid, public.lobby_member_role, text)'::regprocedure
      AND proconfig && ARRAY['search_path=', 'search_path=""']
  ),
  'claim_captain_invite has an empty search path'
);

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.claim_captain_invite(uuid, uuid, public.lobby_member_role, text)',
    'execute'
  ),
  'anon cannot claim captain invitations'
);

SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.claim_captain_invite(uuid, uuid, public.lobby_member_role, text)',
    'execute'
  ),
  'authenticated cannot claim captain invitations'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.claim_captain_invite(uuid, uuid, public.lobby_member_role, text)',
    'execute'
  ),
  'service_role can claim captain invitations'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_proc
    CROSS JOIN LATERAL aclexplode(coalesce(proacl, acldefault('f', proowner)))
    WHERE oid = 'public.claim_captain_invite(uuid, uuid, public.lobby_member_role, text)'::regprocedure
      AND grantee = 0
      AND privilege_type = 'EXECUTE'
  ),
  'PUBLIC cannot claim captain invitations'
);

SELECT ok(
  to_regprocedure('public.complete_observer_join(uuid, uuid)') is not null,
  'complete_observer_join exists'
);

SELECT ok(
  to_regprocedure(
    'public.complete_observer_join(uuid, uuid, public.lobby_member_role)'
  ) is null,
  'observer joining cannot receive an arbitrary captain role'
);

SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.complete_observer_join(uuid, uuid)',
    'execute'
  ),
  'authenticated cannot execute observer joining directly'
);

SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.complete_observer_join(uuid, uuid)',
    'execute'
  ),
  'anon cannot execute observer joining directly'
);

SELECT ok(
  has_function_privilege(
    'service_role',
    'public.complete_observer_join(uuid, uuid)',
    'execute'
  ),
  'service_role can execute observer joining'
);

SELECT ok(
  to_regprocedure(
    'public.complete_lobby_join(uuid, uuid, public.lobby_member_role)'
  ) is null,
  'legacy generic role-assignment RPC was removed'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.lobby_members', 'insert'),
  'authenticated cannot insert lobby_members directly'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.lobby_members', 'update'),
  'authenticated cannot update lobby_members directly'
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

SELECT ok(
  NOT has_table_privilege(
    'authenticated',
    'public.lobby_captain_invites',
    'select'
  ),
  'captain invite hashes remain unavailable to authenticated users'
);

SELECT * FROM finish();
ROLLBACK;
