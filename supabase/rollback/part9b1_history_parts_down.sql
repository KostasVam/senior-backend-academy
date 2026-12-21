-- Part 9B.1: rollback of 20261222000000_history_parts.sql. NOT A MIGRATION: it lives outside
-- supabase/migrations/ so that no command applies it by itself. Run it only with the owner's decision,
-- as `postgres` (SQL editor, or psql), in one transaction. Plan: docs/PRODUCTION_CHANGE_SET_9B1.md.
--
-- It refuses to run while any learner's cloud copy or backup is in format 2: their history then lives
-- partly in history_parts, and dropping that table would delete it. Roll the client back first only
-- when no such row exists (the change set says how to check, and what to do otherwise: the
-- migration stays, and the client of v3.10.0 keeps working for learners still in format 1).
--
-- With no format 2 data, it restores the five functions to their earlier bodies (copied verbatim from
-- the migrations named, by a script, not edited by hand), drops the functions and the table the
-- migration added, restores the list of backup reasons, and removes the version from the migration
-- history. Idempotent: running it twice leaves the same state.

begin;

-- No learner's copy may change between the check below and dropping the table (Part 9B.1 review): a
-- tab still running the new client could otherwise commit a head whose parts are then dropped. Close
-- or reload every tab of the new client first (docs/PRODUCTION_CHANGE_SET_9B1.md).
lock table public.progress, public.backups in exclusive mode;
do $$
begin
  if to_regclass('public.history_parts') is not null then
    execute 'lock table public.history_parts in exclusive mode';
  end if;
end $$;

do $$
begin
  if to_regclass('public.history_parts') is not null and (
       exists (select 1 from public.progress p where coalesce((p.payload ->> 'syncFormat')::integer, 1) >= 2)
       or exists (select 1 from public.backups b where coalesce((b.payload ->> 'syncFormat')::integer, 1) >= 2)
       or exists (select 1 from public.backups b where b.reason = 'before-format-change')) then
    raise exception 'rollback refused: format 2 data exists; dropping history_parts would delete learner history';
  end if;
end $$;

-- private.envelope_counts: as in 20261211000000_progress_sync.sql (copied verbatim by a script).
create or replace function private.envelope_counts(p jsonb) returns jsonb
language sql immutable
set search_path = ''
as $$
  select case when p is null then '{}'::jsonb else jsonb_build_object(
    'attempts', coalesce(jsonb_array_length(p -> 'data' -> 'attempts'), 0),
    'events', coalesce(jsonb_array_length(p -> 'data' -> 'events'), 0),
    'sessions', coalesce(jsonb_array_length(p -> 'data' -> 'sessions'), 0),
    'designs', coalesce(jsonb_array_length(p -> 'data' -> 'designs'), 0),
    'projects', coalesce(jsonb_array_length(p -> 'data' -> 'projects'), 0),
    'stories', coalesce(jsonb_array_length(p -> 'data' -> 'stories'), 0)
  ) end
$$;

-- push_snapshot: as in 20261212000000_coach_access.sql (copied verbatim by a script).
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
  perform private.require_first_party(); -- P8.1.1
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

-- restore_backup: as in 20261212000000_coach_access.sql (copied verbatim by a script).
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
  perform private.require_first_party(); -- P8.1.1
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

-- reset_progress: as in 20261212000000_coach_access.sql (copied verbatim by a script).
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
  perform private.require_first_party(); -- P8.1.1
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
  perform public.delete_coach_context(); -- P8.1.1: the projection goes with the data
  return query select v_row.revision + 1, v_row.epoch + 1;
end;
$$;

-- delete_cloud_data: as in 20261213000000_coach_sharing.sql (copied verbatim by a script).
create or replace function public.delete_cloud_data() returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  perform private.require_first_party(); -- P8.1.1
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  delete from public.backups b where b.user_id = v_uid;
  delete from public.sync_ops o where o.user_id = v_uid;
  delete from public.progress p where p.user_id = v_uid;
  perform public.delete_coach_context(); -- the projection goes with the data, sharing off
  perform private.forget_coach_sharing(); -- P8.1.2: and no sharing state is kept
end;
$$;

drop function if exists public.sync_capabilities();
drop function if exists public.put_history_part(text, jsonb);
drop function if exists public.get_history_parts(text[]);
drop function if exists public.held_history_parts(text[]);
drop function if exists private.prune_history_parts(uuid);
drop function if exists private.parts_present(uuid, jsonb);
drop function if exists private.manifest_valid(jsonb);
drop function if exists private.envelope_part_ids(jsonb);
drop table if exists public.history_parts;

alter table public.backups drop constraint if exists backups_reason_check;
alter table public.backups add constraint backups_reason_check
  check (reason in ('periodic', 'before-conflict', 'before-reset', 'before-restore'));

delete from supabase_migrations.schema_migrations where version = '20261222000000';

commit;
