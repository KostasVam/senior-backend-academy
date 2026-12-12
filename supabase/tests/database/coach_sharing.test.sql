-- Part 8.1 (P8.1.2, review fix): the server-side sharing state (20261213000000_coach_sharing.sql).
-- A push after sharing is switched off is refused, whichever device or tab sends it; switching on
-- again allows pushes; an older snapshot revision never replaces a newer projection; and resets,
-- cloud-data deletion and account deletion leave no sharing state behind.
-- Run with `npx supabase test db` against the local stack. Synthetic users only.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(42);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'sa@example.test', '{}', '{}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-0000000000d2', 'authenticated', 'authenticated', 'sb@example.test', '{}', '{}', now(), now());
insert into private.coach_allowed_clients (client_id, resource, note)
values ('11111111-0000-4000-8000-00000000d11e', 'https://mcp.example.test/functions/v1/academy-mcp', 'pgTAP sharing');

create function pg_temp.env(n integer) returns jsonb language sql as $$
  select jsonb_build_object('syncFormat', 1, 'dataVersion', 5,
    'data', jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', 'a' || n))), 'tombstones', '[]'::jsonb)
$$;
create function pg_temp.ctx(tag text) returns jsonb language sql as $$
  select jsonb_build_object('format', 'sba-coach-context', 'schemaVersion', 1,
    'metadata', jsonb_build_object('generatedAt', '2026-12-12T10:00:00.000Z', 'curriculumVersion', 'cv1'),
    'recommendations', jsonb_build_object('tag', tag))
$$;
create function pg_temp.as_session(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated', 'aud', 'authenticated')::text, true)
$$;
create function pg_temp.as_client(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated', 'aud', 'authenticated',
    'client_id', '11111111-0000-4000-8000-00000000d11e')::text, true)
$$;
create function pg_temp.tag() returns text language sql as $$
  select payload -> 'recommendations' ->> 'tag' from public.get_coach_context()
$$;
grant execute on function pg_temp.env(integer), pg_temp.ctx(text), pg_temp.as_session(text), pg_temp.as_client(text),
  pg_temp.tag() to authenticated;

-- Structure and privileges ------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.coach_sharing'::regclass), 'RLS on coach_sharing');
select ok(not has_table_privilege('authenticated', 'public.coach_sharing', 'select')
  and not has_table_privilege('authenticated', 'public.coach_sharing', 'insert')
  and not has_table_privilege('authenticated', 'public.coach_sharing', 'update')
  and not has_table_privilege('authenticated', 'public.coach_sharing', 'delete'), 'authenticated has no privilege on coach_sharing');
select ok(not has_table_privilege('anon', 'public.coach_sharing', 'select'), 'anon cannot read coach_sharing');
select ok(not has_function_privilege('anon', 'public.enable_coach_sharing(timestamptz)', 'execute'), 'anon cannot switch sharing on');
select ok(has_function_privilege('authenticated', 'public.enable_coach_sharing(timestamptz)', 'execute'), 'authenticated may call enable_coach_sharing');
select ok(not has_function_privilege('anon', 'private.forget_coach_sharing()', 'execute'), 'anon cannot run forget_coach_sharing');
select ok(
  (select bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc
   where oid in ('public.enable_coach_sharing(timestamptz)'::regprocedure, 'public.delete_coach_context()'::regprocedure,
                 'private.forget_coach_sharing()'::regprocedure,
                 'public.push_coach_context(jsonb,bigint,text,integer,timestamptz)'::regprocedure)),
  'the sharing functions are definers with an empty search_path');
select ok(not has_function_privilege('supabase_auth_admin', 'public.enable_coach_sharing(timestamptz)', 'execute')
  and not has_table_privilege('supabase_auth_admin', 'public.coach_sharing', 'select'), 'auth admin has nothing of the sharing state');

-- Sharing is off until switched on ----------------------------------------------------------
set local role authenticated;
select pg_temp.as_session('aaaaaaaa-0000-4000-8000-0000000000d1');
select results_eq($$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 5, pg_temp.env(1)) $$, $$ values (1::bigint, 1) $$, 'A syncs');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('never'), 1, 'cv1', 1, now()) $$,
  'P0001', 'sharing_off', 'a push before sharing was ever switched on is refused');
select lives_ok($$ select public.enable_coach_sharing(now()) $$, 'A switches sharing on');
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a1'), 1, 'cv1', 1, now()) $$, 'then a push is accepted');
select is(pg_temp.tag(), 'a1', 'and stored');
select lives_ok($$ select public.enable_coach_sharing(now()) $$, 'switching on twice is harmless');

-- Monotonic revisions -----------------------------------------------------------------------
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a5'), 5, 'cv1', 1, now()) $$, 'a newer revision replaces it');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('a4'), 4, 'cv1', 1, now()) $$,
  'P0001', 'stale_context_revision', 'a lower revision is refused');
select is(pg_temp.tag(), 'a5', 'the newer projection stays');
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a5b'), 5, 'cv1', 1, now()) $$, 'the same revision may be shared again');
select is(pg_temp.tag(), 'a5b', 'and replaces it');

-- Switching off, from any device -------------------------------------------------------------
-- Two "devices" of one learner are two sessions with the same sub; the database cannot tell them
-- apart, which is the point: the state is the account's, not the device's.
select lives_ok($$ select public.delete_coach_context() $$, 'device 1 switches sharing off');
select is((select count(*)::integer from public.get_coach_context()), 0, 'the projection is gone');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('late'), 6, 'cv1', 1, now()) $$,
  'P0001', 'sharing_off', 'device 2, still sharing locally, cannot recreate it (a late or lost push too)');
select is((select count(*)::integer from public.get_coach_context()), 0, 'still nothing stored');
select pg_temp.as_client('aaaaaaaa-0000-4000-8000-0000000000d1');
select throws_ok($$ select public.enable_coach_sharing(now()) $$, '42501', 'first_party_only', 'an OAuth client cannot switch sharing on');
select is((select count(*)::integer from public.coach_status()), 0, 'client: coach_status is empty while sharing is off');
select pg_temp.as_session('aaaaaaaa-0000-4000-8000-0000000000d1');
select lives_ok($$ select public.enable_coach_sharing(now()) $$, 'switched on again');
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a2'), 2, 'cv1', 1, now()) $$,
  'pushes are accepted again, from any revision since nothing is stored');
select is(pg_temp.tag(), 'a2', 'and stored');

-- A delayed or replayed enable cannot switch sharing back on -------------------------------
-- Device B agreed (and failed to reach the cloud) before device A switched sharing off.
select lives_ok($$ select public.delete_coach_context() $$, 'device A switches sharing off');
select throws_ok($$ select public.enable_coach_sharing(now() - interval '10 minutes') $$,
  'P0001', 'stale_consent', 'an enable with consent from before the switch-off is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('b-late'), 2, 'cv1', 1, now()) $$,
  'P0001', 'sharing_off', 'so device B''s next push is refused');
select lives_ok($$ select public.enable_coach_sharing(now()) $$, 'a fresh consent switches it on');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('lost'), 0, 'cv1', 1, now()) $$,
  'P0001', 'stale_context_revision', 'a lost push from before the switch-off (older than the floor) is refused');
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a2b'), 1, 'cv1', 1, now()) $$,
  'a push at the current cloud revision is accepted');

-- Reset, cloud-data deletion and account deletion ------------------------------------------
select results_eq($$ select * from public.reset_progress(1, false) $$, $$ values (2::bigint, 2) $$, 'A resets');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('after-reset'), 2, 'cv1', 1, now()) $$,
  'P0001', 'sharing_off', 'a reset switched sharing off');
select lives_ok($$ select public.enable_coach_sharing(now()) $$, 'switched on after the reset');
select lives_ok($$ select public.delete_cloud_data() $$, 'A deletes its cloud data');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('after-delete'), 1, 'cv1', 1, now()) $$,
  'P0001', 'sharing_off', 'after deleting cloud data, sharing is off');
select pg_temp.as_session('bbbbbbbb-0000-4000-8000-0000000000d2');
select lives_ok($$ select public.enable_coach_sharing(now()) $$, 'B switches sharing on');
select lives_ok($$ select public.delete_my_account() $$, 'B deletes its account');
reset role;
select is((select count(*)::integer from public.coach_sharing
  where user_id in ('aaaaaaaa-0000-4000-8000-0000000000d1', 'bbbbbbbb-0000-4000-8000-0000000000d2')), 0,
  'delete_cloud_data and account deletion leave no sharing row');

select * from finish();
rollback;
