-- Part 9B (P9B.9): push_coach_context accepts coach context schema versions 1 and 2
-- (20261220000000_coach_context_v2.sql). A well-formed payload of another version is refused with
-- unsupported_schema_version; a malformed one, or one whose versions disagree, with invalid_payload.
-- Run with `npx supabase test db` against the local stack (CI). Synthetic users only.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(11);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('aaaaaaaa-0000-4000-8000-0000000000e1', 'authenticated', 'authenticated', 'v2@example.test', '{}', '{}', now(), now());

create function pg_temp.env(n integer) returns jsonb language sql as $$
  select jsonb_build_object('syncFormat', 1, 'dataVersion', 6,
    'data', jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', 'a' || n))), 'tombstones', '[]'::jsonb)
$$;
create function pg_temp.ctx(version integer, tag text) returns jsonb language sql as $$
  select jsonb_build_object('format', 'sba-coach-context', 'schemaVersion', version,
    'metadata', jsonb_build_object('generatedAt', '2026-12-20T10:00:00.000Z', 'curriculumVersion', 'cv1'),
    'recommendations', jsonb_build_object('tag', tag))
$$;
create function pg_temp.as_session(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated', 'aud', 'authenticated')::text, true)
$$;
grant execute on function pg_temp.env(integer), pg_temp.ctx(integer, text), pg_temp.as_session(text) to authenticated;

select ok(
  (select prosecdef and proconfig @> array['search_path=""'] from pg_proc
   where oid = 'public.push_coach_context(jsonb,bigint,text,integer,timestamptz)'::regprocedure),
  'push_coach_context is still a definer with an empty search_path');
select ok(not has_function_privilege('anon', 'public.push_coach_context(jsonb,bigint,text,integer,timestamptz)', 'execute'),
  'anon still cannot push');

set local role authenticated;
select pg_temp.as_session('aaaaaaaa-0000-4000-8000-0000000000e1');
select results_eq($$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 6, pg_temp.env(1)) $$, $$ values (1::bigint, 1) $$, 'the learner syncs');
select lives_ok($$ select public.enable_coach_sharing(now()) $$, 'and switches sharing on');

select lives_ok($$ select public.push_coach_context(pg_temp.ctx(2, 'v2'), 1, 'cv1', 2, now()) $$, 'a version 2 context is accepted');
select results_eq($$ select schema_version, payload -> 'recommendations' ->> 'tag' from public.get_coach_context() $$,
  $$ values (2, 'v2') $$, 'and stored as version 2');
select lives_ok($$ select public.push_coach_context(pg_temp.ctx(1, 'v1'), 1, 'cv1', 1, now()) $$, 'a version 1 context is still accepted');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx(3, 'v3'), 1, 'cv1', 3, now()) $$,
  'P0001', 'unsupported_schema_version', 'a well-formed version 3 context is refused as unsupported');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx(2, 'x'), 1, 'cv1', 1, now()) $$,
  'P0001', 'invalid_payload', 'versions that disagree are malformed, not unsupported');
select throws_ok($$ select public.push_coach_context(jsonb_set(pg_temp.ctx(2, 'x'), '{schemaVersion}', '"2"'), 1, 'cv1', 2, now()) $$,
  'P0001', 'invalid_payload', 'a string schema version is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx(2, 'x') || '{"data":{}}', 1, 'cv1', 2, now()) $$,
  'P0001', 'invalid_payload', 'version 2 keeps the top-level key allowlist');

select * from finish();
rollback;
