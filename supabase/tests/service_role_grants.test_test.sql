begin;

select plan(3);

-- Hosted projects do not grant API roles table access by default, so the
-- server-side join lookup depends on this explicit grant.
select ok(
  has_column_privilege('service_role', 'public.lobbies', 'password_hash', 'select'),
  'service_role can read lobby password hashes for the join lookup'
);

select ok(
  has_column_privilege('service_role', 'public.lobbies', 'status', 'select'),
  'service_role can read lobby status for the join lookup'
);

select ok(
  not has_column_privilege('authenticated', 'public.lobbies', 'password_hash', 'select'),
  'authenticated users still cannot read lobby password hashes'
);

select * from finish();

rollback;
