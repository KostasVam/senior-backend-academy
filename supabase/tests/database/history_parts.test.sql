-- Part 9B.1: access control and protocol checks for history parts (20261222000000_history_parts.sql).
-- Run with `npx supabase test db` against the local stack (CI). Synthetic users and data only.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(52);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('c1c1c1c1-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'p1@example.test', '{}', '{}', now(), now()),
  ('c2c2c2c2-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'p2@example.test', '{}', '{}', now(), now()),
  ('c3c3c3c3-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'p3@example.test', '{}', '{}', now(), now());

-- A part id (64 hex digits) and a part body.
create function pg_temp.pid(n integer) returns text language sql as $$ select lpad(n::text, 64, '0') $$;
create function pg_temp.part(n integer) returns jsonb language sql as $$
  select jsonb_build_object('partFormat', 1, 'dataVersion', 6,
    'attempts', jsonb_build_array(jsonb_build_object('id', 'p' || n), jsonb_build_object('id', 'q' || n)),
    'events', '[]'::jsonb, 'sessions', '[]'::jsonb)
$$;
-- A format 2 head naming the given parts.
create function pg_temp.head(n integer, ids text[]) returns jsonb language sql as $$
  select jsonb_build_object('syncFormat', 2, 'dataVersion', 6,
    'data', jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', 'h' || n)), 'events', '[]'::jsonb, 'sessions', '[]'::jsonb),
    'tombstones', '[]'::jsonb,
    'history', jsonb_build_object('parts', coalesce((select jsonb_agg(jsonb_build_object('id', i, 'attempts', 2, 'events', 0, 'sessions', 0, 'bytes', 100)) from unnest(ids) i), '[]'::jsonb),
                                  'removed', '[]'::jsonb))
$$;
create function pg_temp.v1(n integer) returns jsonb language sql as $$
  select jsonb_build_object('syncFormat', 1, 'dataVersion', 6,
    'data', jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', 'v' || n))), 'tombstones', '[]'::jsonb)
$$;
grant execute on function pg_temp.pid(integer), pg_temp.part(integer), pg_temp.head(integer, text[]), pg_temp.v1(integer) to authenticated, anon;

-- Structure and privileges ------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.history_parts'::regclass), 'RLS on history_parts');
select ok(not has_table_privilege('anon', 'public.history_parts', 'select'), 'anon cannot read parts');
select ok(not has_table_privilege('authenticated', 'public.history_parts', 'update'), 'a part can never be updated');
select ok(not has_function_privilege('anon', 'public.put_history_part(text,jsonb)', 'execute'), 'anon cannot store parts');
select ok(not has_function_privilege('anon', 'public.get_history_parts(text[])', 'execute'), 'anon cannot read parts through the API');
select ok(not has_function_privilege('anon', 'public.sync_capabilities()', 'execute'), 'anon cannot ask the capabilities');
select ok(not has_function_privilege('anon', 'public.held_history_parts(text[])', 'execute'), 'anon cannot ask which parts are stored');
select ok(not (select prosecdef from pg_proc where oid = 'public.put_history_part(text,jsonb)'::regprocedure), 'put_history_part runs as the caller');

-- User 1 -------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1c1c1c1-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((public.sync_capabilities() ->> 'parts')::boolean, true, 'the database says it stores parts');
select throws_ok($$ select public.put_history_part('xyz', pg_temp.part(1)) $$, 'P0001', 'invalid_payload', 'an id that is not a SHA-256 is refused');
select throws_ok($$ select public.put_history_part(pg_temp.pid(1), '{"attempts":[]}') $$, 'P0001', 'invalid_payload', 'a body without a part format is refused');
select throws_ok(
  $$ select public.put_history_part(pg_temp.pid(9), jsonb_set(pg_temp.part(9), '{big}', to_jsonb(repeat('x', 4200000)))) $$,
  'P0001', 'part_too_large', 'a part over 4 MiB is refused');
select lives_ok($$ select public.put_history_part(pg_temp.pid(1), pg_temp.part(1)) $$, 'a part is stored');
select lives_ok($$ select public.put_history_part(pg_temp.pid(1), pg_temp.part(1)) $$, 'storing it again changes nothing');
select is((select count(*)::integer from public.history_parts), 1, 'once');
select throws_ok(
  $$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 6, pg_temp.head(1, array[pg_temp.pid(1), pg_temp.pid(2)])) $$,
  'P0001', 'missing_part', 'a head naming a part that is not stored is refused');
select throws_ok(
  $$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 6, jsonb_set(pg_temp.head(1, array[]::text[]), '{history}', '{}')) $$,
  'P0001', 'invalid_payload', 'a format 2 head without its list of parts is refused');
select results_eq(
  $$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 6, pg_temp.head(1, array[pg_temp.pid(1)])) $$,
  $$ values (1::bigint, 1) $$, 'a head naming stored parts is written');
select is((select count(*)::integer from public.get_history_parts(array[pg_temp.pid(1)])), 1, 'the owner reads the part');
select throws_ok(
  $$ select * from public.get_history_parts((select array_agg(pg_temp.pid(i)) from generate_series(1, 17) i)) $$,
  'P0001', 'invalid_payload', 'at most 16 parts a request');
select throws_ok(
  $$ select * from public.push_snapshot(1, 1, gen_random_uuid(), 6, pg_temp.v1(2)) $$,
  'P0001', 'sync_format_downgrade', 'a whole-snapshot envelope cannot replace a head');
-- Part 9B.1 review.
select is(
  (select array_agg(h) from public.held_history_parts(array[pg_temp.pid(1), pg_temp.pid(2)]) h),
  array[pg_temp.pid(1)], 'held_history_parts lists the stored parts among those asked');
select throws_ok(
  $$ select * from public.held_history_parts((select array_agg(pg_temp.pid(i)) from generate_series(1, 1001) i)) $$,
  'P0001', 'invalid_payload', 'at most 1,000 ids a request');
select throws_ok(
  $$ select * from public.push_snapshot(1, 1, gen_random_uuid(), 6,
       jsonb_set(pg_temp.head(5, array[pg_temp.pid(1)]), '{history,parts,0,attempts}', '"x"')) $$,
  'P0001', 'invalid_payload', 'a manifest entry without whole counts is refused');
select throws_ok(
  $$ select * from public.push_snapshot(1, 1, gen_random_uuid(), 6,
       jsonb_set(pg_temp.head(5, array[pg_temp.pid(1)]), '{history,parts,0,attempts}', '1.5')) $$,
  'P0001', 'invalid_payload', 'nor a fractional count');
reset role;

-- User 2 cannot see or use user 1's parts ----------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c2c2c2c2-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.history_parts), 0, 'another user sees no part');
select is((select count(*)::integer from public.get_history_parts(array[pg_temp.pid(1)])), 0, 'nor through the API');
select is((select count(*)::integer from public.held_history_parts(array[pg_temp.pid(1)])), 0, 'nor learns that it exists');
select throws_ok(
  $$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 6, pg_temp.head(1, array[pg_temp.pid(1)])) $$,
  'P0001', 'missing_part', 'nor name it in a head');
select throws_ok($$ insert into public.history_parts (user_id, id, payload, size_bytes) values ('c1c1c1c1-0000-4000-8000-000000000001', pg_temp.pid(5), '{}', 2) $$,
  '42501', null, 'nor store a part as user 1');
reset role;

-- A third-party (OAuth, coach) token for user 1 gets nothing (as for progress, P8.1.1) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c1c1c1c1-0000-4000-8000-000000000001","role":"authenticated","client_id":"11111111-0000-4000-8000-00000000c11e"}', true);
select is((select count(*)::integer from public.history_parts), 0, 'an OAuth token reads no part');
select throws_ok($$ select * from public.get_history_parts(array[pg_temp.pid(1)]) $$, '42501', 'first_party_only', 'nor through the API');
select throws_ok($$ select public.put_history_part(pg_temp.pid(7), pg_temp.part(7)) $$, '42501', 'first_party_only', 'nor stores one');
select throws_ok($$ select public.sync_capabilities() $$, '42501', 'first_party_only', 'nor asks the capabilities');
reset role;
select is(
  (select count(*)::integer from pg_policies where schemaname = 'public' and tablename = 'history_parts'
     and permissive = 'RESTRICTIVE' and cmd = 'ALL' and qual like '%client_id%' and with_check like '%client_id%'),
  1, 'a restrictive client_id policy on history_parts');
select is((select count(*)::integer from public.history_parts where user_id = 'c1c1c1c1-0000-4000-8000-000000000001'), 1, 'user 1''s part is still there');

-- User 3: from format 1 to format 2, backups, pruning, restore, reset ------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3c3c3c3-0000-4000-8000-000000000003","role":"authenticated"}', true);
select results_eq($$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 6, pg_temp.v1(1)) $$, $$ values (1::bigint, 1) $$, 'a v3.10.0 client writes format 1');
select lives_ok($$ select public.put_history_part(pg_temp.pid(31), pg_temp.part(31)) $$, 'part 31');
select lives_ok($$ select public.put_history_part(pg_temp.pid(32), pg_temp.part(32)) $$, 'part 32');
select results_eq(
  $$ select * from public.push_snapshot(1, 1, gen_random_uuid(), 6, pg_temp.head(2, array[pg_temp.pid(31)]), 'before-format-change') $$,
  $$ values (2::bigint, 1) $$, 'the first head replaces the whole-snapshot copy');
select is((select reason from public.list_backups() order by created_at desc, revision desc limit 1), 'before-format-change', 'which is kept as a backup');
select results_eq(
  $$ select * from public.push_snapshot(2, 1, gen_random_uuid(), 6, pg_temp.head(3, array[pg_temp.pid(31), pg_temp.pid(32)]), 'before-conflict') $$,
  $$ values (3::bigint, 1) $$, 'a head with two parts');
select is((select (counts ->> 'attempts')::integer from public.list_backups() order by created_at desc, revision desc limit 1), 3,
  'backup counts add the head''s records and those of its parts');
reset role;
-- Age the parts (as the owner of the database), and store one that nothing names.
insert into public.history_parts (user_id, id, payload, size_bytes) values ('c3c3c3c3-0000-4000-8000-000000000003', pg_temp.pid(39), pg_temp.part(39), 100);
update public.history_parts set created_at = now() - interval '3 days' where user_id = 'c3c3c3c3-0000-4000-8000-000000000003';
-- And one that nothing names yet, just uploaded (a device about to push its head).
insert into public.history_parts (user_id, id, payload, size_bytes) values ('c3c3c3c3-0000-4000-8000-000000000003', pg_temp.pid(38), pg_temp.part(38), 100);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3c3c3c3-0000-4000-8000-000000000003","role":"authenticated"}', true);
select results_eq(
  $$ select * from public.push_snapshot(3, 1, gen_random_uuid(), 6, pg_temp.head(4, array[pg_temp.pid(32)]), 'before-conflict') $$,
  $$ values (4::bigint, 1) $$, 'a head that no longer names part 31');
select is(
  (select array_agg(id order by id) from public.history_parts),
  array[pg_temp.pid(31), pg_temp.pid(32), pg_temp.pid(38)],
  'an old part nothing names is removed; parts named by the copy or a backup stay, and so does a fresh one');
reset role;
delete from public.history_parts where id = pg_temp.pid(31) and user_id = 'c3c3c3c3-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"c3c3c3c3-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok(
  format($$ select * from public.restore_backup(%L, 4, gen_random_uuid()) $$,
    (select id from public.backups b where b.payload -> 'history' -> 'parts' @> jsonb_build_array(jsonb_build_object('id', pg_temp.pid(31))) order by created_at limit 1)),
  'P0001', 'missing_part', 'a backup whose part is gone is not restored');
select throws_ok(
  format($$ select * from public.restore_backup(%L, 4, gen_random_uuid()) $$,
    (select id from public.backups b where b.reason = 'before-format-change')),
  'P0001', 'sync_format_downgrade', 'nor a whole-snapshot backup over a copy in parts (Part 9B.1 review)');
select results_eq($$ select * from public.reset_progress(1, false) $$, $$ values (5::bigint, 2) $$, 'reset without a backup');
select is((select count(*)::integer from public.history_parts), 0, 'removes the parts');
select lives_ok($$ select public.put_history_part(pg_temp.pid(33), pg_temp.part(33)) $$, 'a part after the reset');
select lives_ok($$ select public.delete_cloud_data() $$, 'deleting the cloud data');
select is((select count(*)::integer from public.history_parts), 0, 'removes the parts too');
reset role;

select * from finish();
rollback;
