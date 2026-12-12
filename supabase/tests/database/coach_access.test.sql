-- Part 8.1 (P8.1.1): the authorization gate (20261212000000_coach_access.sql).
-- Every table command and every RPC with the claims of a third-party OAuth token (a `client_id`
-- claim), allowlisted or not, next to the same calls with a first-party session (no `client_id`).
-- Run with `npx supabase test db` against the local stack. Synthetic users only.
-- docs/AUTHORIZATION_GATE.md maps these tests to the requirements.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(106);

insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-0000000000c1', 'authenticated', 'authenticated', 'ca@example.test', '{}', '{}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-0000000000c2', 'authenticated', 'authenticated', 'cb@example.test', '{}', '{}', now(), now());
insert into private.coach_allowed_clients (client_id, resource, note)
values ('11111111-0000-4000-8000-00000000c11e', 'https://mcp.example.test/functions/v1/academy-mcp', 'pgTAP');

create function pg_temp.env(n integer) returns jsonb language sql as $$
  select jsonb_build_object('syncFormat', 1, 'dataVersion', 5,
    'data', jsonb_build_object('attempts', jsonb_build_array(jsonb_build_object('id', 'a' || n))), 'tombstones', '[]'::jsonb)
$$;
create function pg_temp.ctx(tag text) returns jsonb language sql as $$
  select jsonb_build_object('format', 'sba-coach-context', 'schemaVersion', 1,
    'metadata', jsonb_build_object('generatedAt', '2026-12-12T10:00:00.000Z', 'curriculumVersion', 'cv1'),
    'recommendations', jsonb_build_object('tag', tag))
$$;
-- Claims: a first-party session, an allowlisted OAuth client and a client not on the allowlist.
create function pg_temp.as_session(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated', 'aud', 'authenticated')::text, true)
$$;
create function pg_temp.as_client(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated', 'aud', 'authenticated',
    'client_id', '11111111-0000-4000-8000-00000000c11e')::text, true)
$$;
create function pg_temp.as_other_client(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated', 'aud', 'authenticated',
    'client_id', '22222222-0000-4000-8000-0000000bad00')::text, true)
$$;
grant execute on function pg_temp.env(integer), pg_temp.ctx(text), pg_temp.as_session(text), pg_temp.as_client(text),
  pg_temp.as_other_client(text) to authenticated;

-- Structure and privileges ------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.coach_context'::regclass), 'RLS on coach_context');
select ok(not has_table_privilege('authenticated', 'public.coach_context', 'insert'), 'authenticated cannot insert coach_context directly');
select ok(not has_table_privilege('authenticated', 'public.coach_context', 'update'), 'authenticated cannot update coach_context directly');
select ok(not has_table_privilege('authenticated', 'public.coach_context', 'delete'), 'authenticated cannot delete coach_context directly');
select ok(not has_table_privilege('anon', 'public.coach_context', 'select'), 'anon cannot read coach_context');
select ok(not has_table_privilege('authenticated', 'private.coach_allowed_clients', 'select'), 'authenticated cannot read the allowlist');
select ok(not has_table_privilege('authenticated', 'private.coach_allowed_clients', 'insert'), 'authenticated cannot add to the allowlist');
select ok(not has_function_privilege('authenticated', 'private.coach_access_token_hook(jsonb)', 'execute'), 'authenticated cannot run the token hook');
select ok(not has_function_privilege('anon', 'public.get_coach_context()', 'execute'), 'anon cannot read a projection');
select ok(not has_function_privilege('anon', 'public.coach_status()', 'execute'), 'anon cannot read the status');
select ok(not has_function_privilege('anon', 'public.push_coach_context(jsonb,bigint,text,integer,timestamptz)', 'execute'), 'anon cannot push a projection');
select ok(not has_function_privilege('anon', 'public.delete_coach_context()', 'execute'), 'anon cannot delete a projection');
select ok(
  (select bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc
   where oid in ('private.coach_reader_allowed()'::regprocedure, 'public.coach_status()'::regprocedure,
                 'public.delete_coach_context()'::regprocedure,
                 'public.push_coach_context(jsonb,bigint,text,integer,timestamptz)'::regprocedure)),
  'the four new definer functions set an empty search_path');
-- supabase_auth_admin (the Auth server, which runs the hook) gets the hook and reading the allowlist only.
select ok(has_function_privilege('supabase_auth_admin', 'private.coach_access_token_hook(jsonb)', 'execute'), 'auth admin runs the hook');
select ok(has_table_privilege('supabase_auth_admin', 'private.coach_allowed_clients', 'select'), 'auth admin reads the allowlist');
select ok(not has_table_privilege('supabase_auth_admin', 'private.coach_allowed_clients', 'insert')
  and not has_table_privilege('supabase_auth_admin', 'private.coach_allowed_clients', 'update')
  and not has_table_privilege('supabase_auth_admin', 'private.coach_allowed_clients', 'delete'), 'auth admin cannot change the allowlist');
select ok(not has_table_privilege('supabase_auth_admin', 'public.coach_context', 'select')
  and not has_table_privilege('supabase_auth_admin', 'public.progress', 'select')
  and not has_table_privilege('supabase_auth_admin', 'public.backups', 'select'), 'auth admin reads no learner table');
select ok(not has_function_privilege('supabase_auth_admin', 'public.push_coach_context(jsonb,bigint,text,integer,timestamptz)', 'execute')
  and not has_function_privilege('supabase_auth_admin', 'private.coach_reader_allowed()', 'execute'), 'auth admin calls no other new function');
select is(
  (select count(*)::integer from pg_policies where schemaname = 'public' and tablename in ('progress', 'backups', 'sync_ops')
     and permissive = 'RESTRICTIVE' and cmd = 'ALL' and qual like '%client_id%' and with_check like '%client_id%'),
  3, 'a restrictive client_id policy on every command of progress, backups and sync_ops');

-- First-party setup: A syncs and shares a projection ----------------------------------------
set local role authenticated;
select pg_temp.as_session('aaaaaaaa-0000-4000-8000-0000000000c1');
select results_eq($$ select * from public.push_snapshot(0, 0, gen_random_uuid(), 5, pg_temp.env(1)) $$, $$ values (1::bigint, 1) $$, 'a session pushes');
select results_eq($$ select * from public.push_snapshot(1, 1, gen_random_uuid(), 5, pg_temp.env(2)) $$, $$ values (2::bigint, 1) $$, 'a session pushes again (one backup)');
select public.enable_coach_sharing(now()); -- 20261213000000: a push needs sharing on
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a1'), 2, 'cv1', 1, now()) $$, 'a session pushes its projection');
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a2'), 2, 'cv1', 1, now()) $$, 'and replaces it');
select is((select payload -> 'recommendations' ->> 'tag' from public.get_coach_context()), 'a2', 'a session reads its own projection');
select results_eq($$ select revision from public.coach_status() $$, $$ values (2::bigint) $$, 'a session reads its status');
-- Validation of the projection.
select throws_ok($$ select public.push_coach_context(jsonb_set(pg_temp.ctx('x'), '{format}', '"sba-progress"'), 2, 'cv1', 1, now()) $$,
  'P0001', 'invalid_payload', 'a payload of another format is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('x'), 2, 'cv1', 2, now()) $$,
  'P0001', 'invalid_payload', 'a schema version that does not match is refused');
select throws_ok($$ select public.push_coach_context(jsonb_set(pg_temp.ctx('x'), '{schemaVersion}', '"1"'), 2, 'cv1', 1, now()) $$,
  'P0001', 'invalid_payload', 'a string schema version is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('x') || '{"data":{"notes":[]}}', 2, 'cv1', 1, now()) $$,
  'P0001', 'invalid_payload', 'a forbidden top-level key (data) is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('x') || '{"tombstones":[]}', 2, 'cv1', 1, now()) $$,
  'P0001', 'invalid_payload', 'a forbidden top-level key (tombstones) is refused');
select throws_ok($$ select public.push_coach_context(jsonb_set(pg_temp.ctx('x'), '{recommendations,big}', to_jsonb(repeat('x', 262200))), 2, 'cv1', 1, now()) $$,
  'P0001', 'context_too_large', 'a projection over 256 KiB is refused');
select throws_ok($$ select public.push_coach_context('[]', 2, 'cv1', 1, now()) $$, 'P0001', 'invalid_payload', 'a non-object is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('x'), -1, 'cv1', 1, now()) $$, 'P0001', 'invalid_payload', 'a negative revision is refused');
select is((select payload -> 'recommendations' ->> 'tag' from public.get_coach_context()), 'a2', 'refused projections changed nothing');
select pg_temp.as_session('bbbbbbbb-0000-4000-8000-0000000000c2');
select public.enable_coach_sharing(now()); -- 20261213000000: a push needs sharing on
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('b1'), 0, 'cv1', 1, now()) $$, 'B pushes its own projection');
reset role;

-- The allowlisted OAuth client acting for A ------------------------------------------------------
set local role authenticated;
select pg_temp.as_client('aaaaaaaa-0000-4000-8000-0000000000c1');
-- Direct table access: nothing on progress, backups or sync_ops.
select is((select count(*)::integer from public.progress), 0, 'client: select progress returns nothing');
select is((select count(*)::integer from public.backups), 0, 'client: select backups returns nothing');
select is((select count(*)::integer from public.sync_ops), 0, 'client: select sync_ops returns nothing');
select throws_ok($$ insert into public.progress (user_id, revision, data_version, payload, size_bytes) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 1, 5, '{}', 2) $$,
  '42501', null, 'client: insert progress is refused');
select throws_ok($$ insert into public.backups (user_id, revision, epoch, data_version, payload, size_bytes, reason) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 1, 1, 5, '{}', 2, 'periodic') $$,
  '42501', null, 'client: insert backups is refused');
select throws_ok($$ insert into public.sync_ops (user_id, op_id, revision, epoch) values ('aaaaaaaa-0000-4000-8000-0000000000c1', gen_random_uuid(), 9, 1) $$,
  '42501', null, 'client: insert sync_ops is refused');
select is_empty($$ update public.progress set payload = '{}' returning 1 $$, 'client: update progress matches no row');
select throws_ok($$ update public.backups set reason = 'periodic' $$, '42501', null, 'client: update backups is refused (no grant)');
select throws_ok($$ update public.sync_ops set revision = 1 $$, '42501', null, 'client: update sync_ops is refused (no grant)');
select is_empty($$ delete from public.progress returning 1 $$, 'client: delete progress matches no row');
select is_empty($$ delete from public.backups returning 1 $$, 'client: delete backups matches no row');
select is_empty($$ delete from public.sync_ops returning 1 $$, 'client: delete sync_ops matches no row');
-- coach_context: no direct write of any kind.
select throws_ok($$ insert into public.coach_context (user_id, snapshot_revision, curriculum_version, schema_version, generated_at, payload) values ('aaaaaaaa-0000-4000-8000-0000000000c1', 1, 'cv1', 1, now(), '{}') $$,
  '42501', null, 'client: insert coach_context is refused');
select throws_ok($$ update public.coach_context set payload = '{}' $$, '42501', null, 'client: update coach_context is refused');
select throws_ok($$ delete from public.coach_context $$, '42501', null, 'client: delete coach_context is refused');
-- Every RPC that touches the sync tables, reads included.
select throws_ok($$ select * from public.push_snapshot(2, 1, gen_random_uuid(), 5, pg_temp.env(3)) $$, '42501', 'first_party_only', 'client: push_snapshot is refused');
select throws_ok($$ select * from public.pull_snapshot() $$, '42501', 'first_party_only', 'client: pull_snapshot is refused');
select throws_ok($$ select * from public.list_backups() $$, '42501', 'first_party_only', 'client: list_backups is refused');
select throws_ok($$ select * from public.get_backup(gen_random_uuid()) $$, '42501', 'first_party_only', 'client: get_backup is refused');
select throws_ok($$ select * from public.restore_backup(gen_random_uuid(), 2, gen_random_uuid()) $$, '42501', 'first_party_only', 'client: restore_backup is refused');
select throws_ok($$ select * from public.reset_progress(1, false) $$, '42501', 'first_party_only', 'client: reset_progress is refused');
select throws_ok($$ select public.delete_cloud_data() $$, '42501', 'first_party_only', 'client: delete_cloud_data is refused');
select throws_ok($$ select public.delete_my_account() $$, '42501', 'first_party_only', 'client: delete_my_account is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('evil'), 9, 'cv1', 1, now()) $$, '42501', 'first_party_only', 'client: push_coach_context is refused');
select throws_ok($$ select public.delete_coach_context() $$, '42501', 'first_party_only', 'client: delete_coach_context is refused');
-- What it may do: read its own user's projection and status.
select is((select payload -> 'recommendations' ->> 'tag' from public.get_coach_context()), 'a2', 'client: get_coach_context returns its user''s projection');
select is((select count(*)::integer from public.get_coach_context()), 1, 'client: exactly one row');
select results_eq($$ select revision from public.coach_status() $$, $$ values (2::bigint) $$, 'client: coach_status returns the current revision');
select is((select count(*)::integer from public.coach_context), 1, 'client: a direct select sees only its own row');
select is((select count(*)::integer from public.coach_context where user_id = 'bbbbbbbb-0000-4000-8000-0000000000c2'), 0, 'client: B''s row is invisible');
reset role;

-- The same client acting for B reads only B -------------------------------------------------------
set local role authenticated;
select pg_temp.as_client('bbbbbbbb-0000-4000-8000-0000000000c2');
select is((select payload -> 'recommendations' ->> 'tag' from public.get_coach_context()), 'b1', 'client for B reads B''s projection, not A''s');
select is((select count(*)::integer from public.coach_status()), 0, 'client for B: no progress row, empty status');
reset role;

-- A client that is not on the allowlist ------------------------------------------------------------
set local role authenticated;
select pg_temp.as_other_client('aaaaaaaa-0000-4000-8000-0000000000c1');
select throws_ok($$ select * from public.get_coach_context() $$, '42501', 'client_not_allowed', 'other client: get_coach_context is refused');
select throws_ok($$ select * from public.coach_status() $$, '42501', 'client_not_allowed', 'other client: coach_status is refused');
select is((select count(*)::integer from public.coach_context), 0, 'other client: a direct select returns nothing');
select is((select count(*)::integer from public.progress), 0, 'other client: select progress returns nothing');
select throws_ok($$ select * from public.pull_snapshot() $$, '42501', 'first_party_only', 'other client: pull_snapshot is refused');
select throws_ok($$ select public.delete_my_account() $$, '42501', 'first_party_only', 'other client: delete_my_account is refused');
-- An empty client_id is still a third-party token.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-0000000000c1","role":"authenticated","client_id":""}', true);
select is((select count(*)::integer from public.progress), 0, 'empty client_id: select progress returns nothing');
select throws_ok($$ select public.delete_cloud_data() $$, '42501', 'first_party_only', 'empty client_id: delete_cloud_data is refused');
select throws_ok($$ select * from public.get_coach_context() $$, '42501', 'client_not_allowed', 'empty client_id: get_coach_context is refused');
-- A client_id claim that is present but JSON null is a third-party token too.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-0000000000c1","role":"authenticated","client_id":null}', true);
select is((select count(*)::integer from public.progress), 0, 'null client_id: select progress returns nothing');
select throws_ok($$ select * from public.pull_snapshot() $$, '42501', 'first_party_only', 'null client_id: pull_snapshot is refused');
select throws_ok($$ select public.delete_my_account() $$, '42501', 'first_party_only', 'null client_id: delete_my_account is refused');
select throws_ok($$ select public.push_coach_context(pg_temp.ctx('evil'), 9, 'cv1', 1, now()) $$, '42501', 'first_party_only', 'null client_id: push_coach_context is refused');
select throws_ok($$ select * from public.get_coach_context() $$, '42501', 'client_not_allowed', 'null client_id: get_coach_context is refused');
select is((select count(*)::integer from public.coach_context), 0, 'null client_id: a direct select returns nothing');
reset role;

-- Nothing the clients tried changed anything --------------------------------------------------------
select is((select revision from public.progress where user_id = 'aaaaaaaa-0000-4000-8000-0000000000c1'), 2::bigint, 'A''s snapshot is unchanged');
select ok((select payload <> '{}'::jsonb from public.progress where user_id = 'aaaaaaaa-0000-4000-8000-0000000000c1'), 'A''s payload is intact');
select is((select count(*)::integer from public.backups where user_id = 'aaaaaaaa-0000-4000-8000-0000000000c1'), 1, 'A''s backup is intact');
select is((select count(*)::integer from public.sync_ops where user_id = 'aaaaaaaa-0000-4000-8000-0000000000c1'), 2, 'A''s operation ids are intact');
select is((select payload -> 'recommendations' ->> 'tag' from public.coach_context where user_id = 'aaaaaaaa-0000-4000-8000-0000000000c1'), 'a2', 'A''s projection is unchanged');
select is((select count(*)::integer from auth.users where id = 'aaaaaaaa-0000-4000-8000-0000000000c1'), 1, 'A''s account remains');

-- The access token hook --------------------------------------------------------------------------
select is(
  private.coach_access_token_hook('{"user_id":"x","claims":{"sub":"x","aud":"authenticated","role":"authenticated"}}'),
  '{"user_id":"x","claims":{"sub":"x","aud":"authenticated","role":"authenticated"}}'::jsonb,
  'hook: a first-party token is unchanged');
select is(
  private.coach_access_token_hook('{"claims":{"aud":"authenticated","client_id":"11111111-0000-4000-8000-00000000c11e"}}') -> 'claims' ->> 'aud',
  'https://mcp.example.test/functions/v1/academy-mcp', 'hook: an allowlisted client''s token gets the resource audience');
select is(
  private.coach_access_token_hook('{"claims":{"aud":"authenticated","client_id":"22222222-0000-4000-8000-0000000bad00"}}') -> 'claims' ->> 'aud',
  'authenticated', 'hook: another client''s token is unchanged');
select is(
  private.coach_access_token_hook('{"claims":{"aud":"authenticated","client_id":null}}') -> 'claims' ->> 'aud',
  'authenticated', 'hook: a null client_id leaves the token unchanged');
-- Any error inside the hook returns the event unchanged (here: a role that cannot read the allowlist).
grant execute on function private.coach_access_token_hook(jsonb) to authenticated;
set local role authenticated;
select is(
  private.coach_access_token_hook('{"claims":{"aud":"authenticated","client_id":"11111111-0000-4000-8000-00000000c11e"}}'),
  '{"claims":{"aud":"authenticated","client_id":"11111111-0000-4000-8000-00000000c11e"}}'::jsonb,
  'hook: an error inside it returns the token unchanged, so sign-in never breaks');
reset role;
revoke execute on function private.coach_access_token_hook(jsonb) from authenticated;

-- Cascades: sharing off, reset, delete_cloud_data and account deletion remove the projection ----
set local role authenticated;
select pg_temp.as_session('bbbbbbbb-0000-4000-8000-0000000000c2');
select lives_ok($$ select public.delete_coach_context() $$, 'B switches sharing off');
select is((select count(*)::integer from public.get_coach_context()), 0, 'B''s projection is gone');
select pg_temp.as_session('aaaaaaaa-0000-4000-8000-0000000000c1');
select results_eq($$ select * from public.reset_progress(1, true) $$, $$ values (3::bigint, 2) $$, 'A resets');
select is((select count(*)::integer from public.get_coach_context()), 0, 'the reset deleted A''s projection');
-- Sharing is off now: the client learns nothing from coach_status, the session still does.
select pg_temp.as_client('aaaaaaaa-0000-4000-8000-0000000000c1');
select is((select count(*)::integer from public.coach_status()), 0, 'client: coach_status is empty while sharing is off');
select pg_temp.as_session('aaaaaaaa-0000-4000-8000-0000000000c1');
select is((select count(*)::integer from public.coach_status()), 1, 'session: coach_status still answers while sharing is off');
select public.enable_coach_sharing(now()); -- 20261213000000: a push needs sharing on
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('a3'), 3, 'cv1', 1, now()) $$, 'A shares again');
select lives_ok($$ select public.delete_cloud_data() $$, 'A deletes its cloud data');
select is((select count(*)::integer from public.get_coach_context()), 0, 'delete_cloud_data deleted A''s projection');
select pg_temp.as_session('bbbbbbbb-0000-4000-8000-0000000000c2');
select public.enable_coach_sharing(now()); -- 20261213000000: a push needs sharing on
select lives_ok($$ select public.push_coach_context(pg_temp.ctx('b2'), 0, 'cv1', 1, now()) $$, 'B shares again');
select lives_ok($$ select public.delete_my_account() $$, 'B deletes its account');
reset role;
select is((select count(*)::integer from public.coach_context where user_id = 'bbbbbbbb-0000-4000-8000-0000000000c2'), 0, 'account deletion deleted B''s projection');
select is((select count(*)::integer from auth.users where id = 'aaaaaaaa-0000-4000-8000-0000000000c1'), 1, 'A''s account remains');

select * from finish();
rollback;
