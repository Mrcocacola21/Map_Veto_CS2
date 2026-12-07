-- New enum values must be committed before they can be used, so they live in
-- their own migration.
alter type public.match_format add value if not exists 'BO1' before 'BO3';
alter type public.veto_action_type add value if not exists 'SIDE';
