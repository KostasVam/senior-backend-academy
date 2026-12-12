-- Part 8.1 (P8.1.4): rollback of the AI coach database changes. NOT A MIGRATION: it lives outside
-- supabase/migrations/ so that no command applies it by itself. Run it only with the owner's decision,
-- as `postgres` (SQL editor, or psql), in one transaction. Plan: docs/PRODUCTION_CHANGE_SET_8_1.md,
-- step 2.
--
-- It reverses 20261212000000_coach_access.sql and 20261213000000_coach_sharing.sql:
--   1. restores the eight sync functions to their Part 6.1 bodies (copied verbatim from
--      20261211000000_progress_sync.sql; generated, not edited by hand), so they no longer call
--      private.require_first_party() or touch the coach tables;
--   2. drops the RESTRICTIVE first-party policies on progress, backups and sync_ops;
--   3. drops every coach table and function. Every shared coach summary and sharing state is deleted;
--   4. removes the two versions from the migration history, so that a later `db push` applies them again.
-- Learner progress, backups and operation records are not touched.
--
-- BEFORE running it: disable the Custom Access Token Hook (it calls private.coach_access_token_hook,
-- which this drops; a hook that points at a missing function would break every sign-in), disable the
-- OAuth 2.1 server, and delete the academy-mcp function. After it, the schema is the v3.3.0 one: an OAuth
-- token would again inherit a session's privileges, so the OAuth server must stay off.
--
-- Tested on a local stack (P8.1.4), with the hook and the OAuth server disabled first: applied after both
-- migrations, then the v3.3.0 pgTAP suite (progress_sync.test.sql at v3.3.0, 58 tests) and the sync API
-- tests (14) passed, and the migrations applied again cleanly afterwards (206 pgTAP and 59 API tests passed;
-- docs/PART8_1_REPORT.md). With the hook still enabled, every sign-in failed ("Error running hook URI").
-- Not idempotent: run a second time, it stops at the first missing object and its transaction changes
-- nothing.

begin;

-- 1. The Part 6.1 sync functions.
create or replace function public.push_snapshot(
  p_expected_revision bigint,
  p_expected_epoch integer,
  p_op_id uuid,
  p_data_version integer,
  p_payload jsonb,
  p_backup_reason text default null
) returns table (revision bigint, epoch integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_size integer;
  v_row public.progress;
  v_done public.sync_ops;
  v_revision bigint;
  v_epoch integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  select * into v_done from public.sync_ops o where o.user_id = v_uid and o.op_id = p_op_id;
  if found then
    return query select v_done.revision, v_done.epoch;
    return;
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or (p_payload ->> 'syncFormat') is null
     or (p_payload ->> 'dataVersion')::integer is distinct from p_data_version
     or p_data_version < 1
     or (p_backup_reason is not null and p_backup_reason not in ('before-conflict')) then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  v_size := octet_length(p_payload::text);
  if v_size > 5242880 then
    raise exception 'snapshot_too_large' using errcode = 'P0001', detail = v_size::text;
  end if;

  select * into v_row from public.progress p where p.user_id = v_uid for update;
  if not found then
    if p_expected_revision <> 0 then
      raise exception 'stale_revision' using errcode = 'P0001';
    end if;
    begin
      insert into public.progress (user_id, revision, epoch, data_version, payload, size_bytes, last_op_id)
      values (v_uid, 1, 1, p_data_version, p_payload, v_size, p_op_id);
    exception when unique_violation then
      -- Another device created the row first.
      raise exception 'stale_revision' using errcode = 'P0001';
    end;
    v_revision := 1;
    v_epoch := 1;
  else
    if v_row.epoch <> p_expected_epoch then
      raise exception 'epoch_mismatch' using errcode = 'P0001', detail = v_row.epoch::text;
    end if;
    if v_row.revision <> p_expected_revision then
      raise exception 'stale_revision' using errcode = 'P0001', detail = v_row.revision::text;
    end if;
    if p_data_version < v_row.data_version then
      raise exception 'data_version_downgrade' using errcode = 'P0001';
    end if;
    if v_row.payload is not null and v_row.payload <> p_payload
       and (p_backup_reason is not null or v_row.last_backup_at is null or v_row.last_backup_at < now() - interval '24 hours') then
      perform private.take_backup(v_row, coalesce(p_backup_reason, 'periodic'));
      v_row.last_backup_at := now();
    end if;
    update public.progress p
      set revision = v_row.revision + 1, data_version = p_data_version, payload = p_payload, size_bytes = v_size,
          last_op_id = p_op_id, last_backup_at = v_row.last_backup_at
      where p.user_id = v_uid;
    v_revision := v_row.revision + 1;
    v_epoch := v_row.epoch;
  end if;

  insert into public.sync_ops (user_id, op_id, revision, epoch) values (v_uid, p_op_id, v_revision, v_epoch);
  return query select v_revision, v_epoch;
end;
$$;

create or replace function public.pull_snapshot()
returns table (revision bigint, epoch integer, data_version integer, payload jsonb, updated_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select p.revision, p.epoch, p.data_version, p.payload, p.updated_at
  from public.progress p where p.user_id = auth.uid()
$$;

create or replace function public.list_backups()
returns table (id uuid, revision bigint, epoch integer, data_version integer, reason text, counts jsonb, size_bytes integer, created_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select b.id, b.revision, b.epoch, b.data_version, b.reason, b.counts, b.size_bytes, b.created_at
  from public.backups b where b.user_id = auth.uid()
  order by b.created_at desc, b.revision desc
$$;

create or replace function public.get_backup(p_id uuid)
returns table (id uuid, revision bigint, epoch integer, data_version integer, payload jsonb, created_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select b.id, b.revision, b.epoch, b.data_version, b.payload, b.created_at
  from public.backups b where b.user_id = auth.uid() and b.id = p_id
$$;

create or replace function public.restore_backup(p_id uuid, p_expected_revision bigint, p_op_id uuid)
returns table (revision bigint, epoch integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.progress;
  v_backup public.backups;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  select * into v_backup from public.backups b where b.user_id = v_uid and b.id = p_id;
  if not found then
    raise exception 'backup_not_found' using errcode = 'P0001';
  end if;
  select * into v_row from public.progress p where p.user_id = v_uid for update;
  if not found or v_row.revision <> p_expected_revision then
    raise exception 'stale_revision' using errcode = 'P0001';
  end if;
  if v_backup.data_version > v_row.data_version then
    raise exception 'data_version_downgrade' using errcode = 'P0001';
  end if;
  perform private.take_backup(v_row, 'before-restore');
  update public.progress p
    set revision = v_row.revision + 1, payload = v_backup.payload, size_bytes = v_backup.size_bytes,
        last_op_id = p_op_id, last_backup_at = now()
    where p.user_id = v_uid;
  insert into public.sync_ops (user_id, op_id, revision, epoch) values (v_uid, p_op_id, v_row.revision + 1, v_row.epoch);
  return query select v_row.revision + 1, v_row.epoch;
end;
$$;

create or replace function public.reset_progress(p_expected_epoch integer, p_keep_backup boolean)
returns table (revision bigint, epoch integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.progress;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  select * into v_row from public.progress p where p.user_id = v_uid for update;
  if not found then
    raise exception 'nothing_to_reset' using errcode = 'P0001';
  end if;
  if v_row.epoch <> p_expected_epoch then
    raise exception 'epoch_mismatch' using errcode = 'P0001';
  end if;
  if p_keep_backup then
    perform private.take_backup(v_row, 'before-reset');
  else
    delete from public.backups b where b.user_id = v_uid;
  end if;
  update public.progress p
    set revision = v_row.revision + 1, epoch = v_row.epoch + 1, payload = null, size_bytes = 0, last_op_id = null
    where p.user_id = v_uid;
  delete from public.sync_ops o where o.user_id = v_uid;
  return query select v_row.revision + 1, v_row.epoch + 1;
end;
$$;

create or replace function public.delete_cloud_data() returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  delete from public.backups b where b.user_id = v_uid;
  delete from public.sync_ops o where o.user_id = v_uid;
  delete from public.progress p where p.user_id = v_uid;
end;
$$;

create or replace function public.delete_my_account() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  delete from auth.users u where u.id = v_uid;
end;
$$;

-- 2. The first-party policies.
drop policy progress_first_party on public.progress;
drop policy backups_first_party on public.backups;
drop policy sync_ops_first_party on public.sync_ops;

-- 3. The coach objects. The policy on coach_context goes with the table; coach_reader_allowed after it.
drop function public.enable_coach_sharing(timestamptz);
drop function private.forget_coach_sharing();
drop function public.push_coach_context(jsonb, bigint, text, integer, timestamptz);
drop function public.delete_coach_context();
drop function public.get_coach_context();
drop function public.coach_status();
drop function private.coach_access_token_hook(jsonb);
drop table public.coach_sharing;
drop table public.coach_context;
drop function private.coach_reader_allowed();
drop table private.coach_allowed_clients;
drop function private.require_first_party();
revoke usage on schema private from supabase_auth_admin;

-- 4. The migration history.
delete from supabase_migrations.schema_migrations where version in ('20261212000000', '20261213000000');

commit;
