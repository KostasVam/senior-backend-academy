-- Part 6.1 (P6.1.3): access control and protocol checks for the progress sync schema.
-- Run with `npx supabase test db` against the local stack. Synthetic users only.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(58);

-- Two synthetic users.
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'a@example.test', '{}', '{}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'b@example.test', '{}', '{}', now(), now());

create function pg_temp.env(n integer) returns jsonb language sql as $$
  select jsonb_build_object('syncFormat', 1, 'dataVersion', 5,
    'data', jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', 'a' || n)), 'events', '[]'::jsonb),
    'tombstones', '[]'::jsonb)
$$;
grant execute on function pg_temp.env(integer) to authenticated, anon;

-- Structure and privileges ------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.progress'::regclass), 'RLS on progress');
select ok((select relrowsecurity from pg_class where oid = 'public.backups'::regclass), 'RLS on backups');
select ok((select relrowsecurity from pg_class where oid = 'public.sync_ops'::regclass), 'RLS on sync_ops');
select ok(not has_table_privilege('anon', 'public.progress', 'select'), 'anon cannot read progress');
select ok(not has_table_privilege('anon', 'public.backups', 'select'), 'anon cannot read backups');
select ok(not has_table_privilege('anon', 'public.sync_ops', 'insert'), 'anon cannot write sync_ops');
select ok(not has_function_privilege('anon', 'public.push_snapshot(bigint,integer,uuid,integer,jsonb,text)', 'execute'), 'anon cannot push');
select ok(not has_function_privilege('anon', 'public.pull_snapshot()', 'execute'), 'anon cannot pull');
select ok(not has_function_privilege('anon', 'public.delete_my_account()', 'execute'), 'anon cannot delete accounts');
select ok(not has_function_privilege('public', 'public.reset_progress(integer,boolean)', 'execute'), 'PUBLIC cannot reset');
select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon cannot use the private schema');
select ok(not has_table_privilege('authenticated', 'auth.users', 'delete'), 'authenticated cannot delete auth.users directly');
-- P8.1.1 (20261212000000_coach_access.sql) adds four reviewed definer functions; the list is exact.
select is(
  (select array_agg(n.nspname || '.' || p.proname order by n.nspname, p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef),
  array['private.coach_reader_allowed', 'private.forget_coach_sharing', 'public.coach_status',
        'public.delete_coach_context', 'public.delete_my_account', 'public.enable_coach_sharing',
        'public.push_coach_context']::text[],
  'exactly the reviewed security definer functions');
select ok(
  (select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.delete_my_account()'::regprocedure),
  'delete_my_account is definer with an empty search_path');
select ok(
  (select bool_and(proconfig @> array['search_path=""']) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.proname not like 'pg_%'),
  'every function sets an empty search_path');

-- Anonymous callers ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select * from public.push_snapshot(0, 1, gen_random_uuid(), 5, pg_temp.env(1)) $$, '42501', null, 'anon push is refused');
select throws_ok($$ select * from public.progress $$, '42501', null, 'anon select is refused');
reset role;

-- Authenticated without a subject -------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$ select * from public.push_snapshot(0, 1, gen_random_uuid(), 5, pg_temp.env(1)) $$, 'P0001', 'not_authenticated', 'no subject, no write');
reset role;

-- User A: the protocol -----------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select results_eq(
  $$ select * from public.push_snapshot(0, 0, '00000000-0000-4000-8000-0000000000a1', 5, pg_temp.env(1)) $$,
  $$ values (1::bigint, 1) $$, 'first push creates revision 1, epoch 1');
select results_eq(
  $$ select * from public.push_snapshot(0, 0, '00000000-0000-4000-8000-0000000000a1', 5, pg_temp.env(1)) $$,
  $$ values (1::bigint, 1) $$, 'retrying the same operation returns the committed revision');
select throws_ok($$ select * from public.push_snapshot(0, 1, gen_random_uuid(), 5, pg_temp.env(2)) $$, 'P0001', 'stale_revision', 'a second first push is stale');
select results_eq(
  $$ select * from public.push_snapshot(1, 1, '00000000-0000-4000-8000-0000000000a2', 5, pg_temp.env(2)) $$,
  $$ values (2::bigint, 1) $$, 'compare-and-swap from revision 1');
select throws_ok($$ select * from public.push_snapshot(1, 1, gen_random_uuid(), 5, pg_temp.env(3)) $$, 'P0001', 'stale_revision', 'a stale revision never overwrites');
select throws_ok($$ select * from public.push_snapshot(2, 2, gen_random_uuid(), 5, pg_temp.env(3)) $$, 'P0001', 'epoch_mismatch', 'a wrong epoch is refused');
select throws_ok(
  $$ select * from public.push_snapshot(2, 1, gen_random_uuid(), 4, jsonb_set(pg_temp.env(3), '{dataVersion}', '4')) $$,
  'P0001', 'data_version_downgrade', 'an older data version is refused');
select throws_ok($$ select * from public.push_snapshot(2, 1, gen_random_uuid(), 5, '{"dataVersion":5}') $$, 'P0001', 'invalid_payload', 'an envelope without a format is refused');
select throws_ok($$ select * from public.push_snapshot(2, 1, gen_random_uuid(), 6, pg_temp.env(3)) $$, 'P0001', 'invalid_payload', 'a version that does not match the envelope is refused');
select throws_ok(
  $$ select * from public.push_snapshot(2, 1, gen_random_uuid(), 5, jsonb_set(pg_temp.env(3), '{data,big}', to_jsonb(repeat('x', 5300000)))) $$,
  'P0001', 'snapshot_too_large', 'a snapshot over 5 MiB is refused');
select is((select revision from public.pull_snapshot()), 2::bigint, 'refused writes changed nothing');
select is((select count(*)::integer from public.list_backups()), 1, 'the first change to a snapshot is backed up');
select is((select reason from public.list_backups() limit 1), 'periodic', 'as a periodic backup');
select is((select (counts ->> 'attempts')::integer from public.list_backups() limit 1), 1, 'with counts computed by the database');

-- Retention: many pushes that each request a backup keep at most seven.
do $$
declare r bigint := 2;
begin
  for i in 1..10 loop
    perform * from public.push_snapshot(r, 1, gen_random_uuid(), 5, pg_temp.env(10 + i), 'before-conflict');
    r := r + 1;
  end loop;
end $$;
select is((select revision from public.pull_snapshot()), 12::bigint, 'ten more revisions');
select is((select count(*)::integer from public.list_backups()), 7, 'at most seven backups are kept');
select is((select count(*)::integer from public.sync_ops), 12, 'operation ids are recorded');

-- Direct writes cannot break the rules.
select throws_ok($$ update public.progress set revision = 3 $$, 'P0001', 'stale_revision', 'a direct write cannot move the revision back');
select throws_ok($$ update public.progress set revision = revision + 1, data_version = 4 $$, 'P0001', 'data_version_downgrade', 'nor downgrade');
select throws_ok(
  $$ insert into public.progress (user_id, revision, data_version, payload, size_bytes) values ('bbbbbbbb-0000-4000-8000-000000000002', 1, 5, '{}', 2) $$,
  '42501', null, 'A cannot create a row for B');

-- Restore: the current snapshot is backed up first and the backup becomes a new revision.
select results_eq(
  $$ select * from public.restore_backup((select id from public.list_backups() order by revision limit 1), 12, gen_random_uuid()) $$,
  $$ values (13::bigint, 1) $$, 'a backup is restored as revision 13');
select is((select reason from public.list_backups() limit 1), 'before-restore', 'after backing up the current snapshot');
reset role;

-- User B: isolation ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.pull_snapshot()), 0, 'B sees no snapshot of A');
select is((select count(*)::integer from public.progress), 0, 'B selects no row of A');
select is((select count(*)::integer from public.backups), 0, 'B sees no backup of A');
select lives_ok($$ update public.progress set payload = '{}' where user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$, 'B''s update of A matches no row');
select lives_ok($$ delete from public.backups $$, 'B''s delete of backups matches no row of A');
select throws_ok(
  $$ select * from public.restore_backup((select id from public.backups limit 1), 0, gen_random_uuid()) $$,
  'P0001', 'backup_not_found', 'B cannot restore a backup it cannot see');
select results_eq(
  $$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 5, pg_temp.env(99)) $$,
  $$ values (1::bigint, 1) $$, 'B''s first push creates B''s own row');
select lives_ok($$ select public.delete_my_account() $$, 'B deletes B''s own account');
reset role;
select is((select payload from public.progress where user_id = 'aaaaaaaa-0000-4000-8000-000000000001') <> '{}'::jsonb, true, 'A''s snapshot was not changed by B');
select is((select count(*)::integer from public.backups where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'), 7, 'A''s backups were not deleted by B');
select is((select count(*)::integer from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000002'), 0, 'B is gone');
select is((select count(*)::integer from public.progress where user_id = 'bbbbbbbb-0000-4000-8000-000000000002'), 0, 'with B''s rows');
select is((select count(*)::integer from auth.users where id = 'aaaaaaaa-0000-4000-8000-000000000001'), 1, 'A is untouched');

-- User A: reset and deletion -----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select results_eq($$ select * from public.reset_progress(1, true) $$, $$ values (14::bigint, 2) $$, 'a reset advances the epoch');
select is((select payload from public.pull_snapshot()), null, 'and empties the snapshot');
select throws_ok($$ select * from public.push_snapshot(14, 1, gen_random_uuid(), 5, pg_temp.env(1)) $$, 'P0001', 'epoch_mismatch', 'a device on the old epoch cannot write');
select lives_ok($$ select public.delete_cloud_data() $$, 'A deletes all cloud data');
reset role;
select is((select count(*)::integer from public.progress where user_id = 'aaaaaaaa-0000-4000-8000-000000000001')
        + (select count(*)::integer from public.backups where user_id = 'aaaaaaaa-0000-4000-8000-000000000001')
        + (select count(*)::integer from public.sync_ops where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'), 0, 'no row of A is left');

select * from finish();
rollback;
