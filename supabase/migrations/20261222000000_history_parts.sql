-- Part 9B.1: sealed history parts for progress sync (cloud format 2).
-- Design: docs/PART9B1_REPORT.md; deployment and rollback: docs/PRODUCTION_CHANGE_SET_9B1.md.
--
-- Before this, the whole learner history travelled in one envelope of at most 5 MiB, which a
-- realistic history passes at about 4,000 answers. Format 2 keeps the oldest records in immutable
-- parts named by the SHA-256 of their content (computed and checked by the client), and a small head
-- with the rest and a manifest of the parts. This migration:
--   * adds the part store (owner-only, immutable, at most 4 MiB a part);
--   * makes push_snapshot refuse a head that names a part the account does not hold, so a history
--     with a missing part is never published, and refuse going back from format 2 to format 1;
--   * keeps a backup of the whole-snapshot copy when the first format 2 head replaces it;
--   * keeps every part a head or a backup names, and removes the others after two days;
--   * removes parts with the cloud data, on reset without a backup, and with the account.
-- Format 1 envelopes are accepted exactly as before, so `v3.10.0` clients keep working until a
-- format 2 head is written; they then stop writing and say that a newer version wrote the copy.

create table public.history_parts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[0-9a-f]{64}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  size_bytes integer not null check (size_bytes between 1 and 4194304),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.history_parts enable row level security;
create policy history_parts_owner on public.history_parts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.history_parts from anon, authenticated, public;
-- No update: a part never changes. Insert and delete stay under RLS like the other progress tables.
grant select, insert, delete on public.history_parts to authenticated;
-- As for progress, backups and sync_ops (20261212000000, P8.1.1): an OAuth (coach) token gets nothing.
create policy history_parts_first_party on public.history_parts as restrictive for all to public
  using ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')))
  with check ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')));

-- The new backup reason.
alter table public.backups drop constraint backups_reason_check;
alter table public.backups add constraint backups_reason_check
  check (reason in ('periodic', 'before-conflict', 'before-reset', 'before-restore', 'before-format-change'));

-- The ids of the parts an envelope names (none for format 1 or null).
create function private.envelope_part_ids(p jsonb) returns text[]
language sql immutable
set search_path = ''
as $$
  select coalesce(array_agg(e ->> 'id'), '{}'::text[])
  from jsonb_array_elements(case when jsonb_typeof(p -> 'history' -> 'parts') = 'array' then p -> 'history' -> 'parts' else '[]'::jsonb end) e
$$;

-- Whether every entry of an envelope's manifest is well formed: a part id and whole counts (Part 9B.1
-- review: the counts are summed for the backup list, so a malformed entry must not get in).
create function private.manifest_valid(p jsonb) returns boolean
language sql immutable
set search_path = ''
as $$
  select coalesce(bool_and(
    jsonb_typeof(e) = 'object' and coalesce(e ->> 'id', '') ~ '^[0-9a-f]{64}$'
    and jsonb_typeof(e -> 'attempts') = 'number' and (e ->> 'attempts') ~ '^[0-9]{1,9}$'
    and jsonb_typeof(e -> 'events') = 'number' and (e ->> 'events') ~ '^[0-9]{1,9}$'
    and jsonb_typeof(e -> 'sessions') = 'number' and (e ->> 'sessions') ~ '^[0-9]{1,9}$'), true)
  from jsonb_array_elements(case when jsonb_typeof(p -> 'history' -> 'parts') = 'array' then p -> 'history' -> 'parts' else '[]'::jsonb end) e
$$;

-- Counts for the backup list: the head's own records plus those its parts hold.
create or replace function private.envelope_counts(p jsonb) returns jsonb
language sql immutable
set search_path = ''
as $$
  select case when p is null then '{}'::jsonb else jsonb_build_object(
    'attempts', coalesce(jsonb_array_length(p -> 'data' -> 'attempts'), 0)
      + coalesce((select sum((e ->> 'attempts')::integer) from jsonb_array_elements(
          case when jsonb_typeof(p -> 'history' -> 'parts') = 'array' then p -> 'history' -> 'parts' else '[]'::jsonb end) e), 0),
    'events', coalesce(jsonb_array_length(p -> 'data' -> 'events'), 0)
      + coalesce((select sum((e ->> 'events')::integer) from jsonb_array_elements(
          case when jsonb_typeof(p -> 'history' -> 'parts') = 'array' then p -> 'history' -> 'parts' else '[]'::jsonb end) e), 0),
    'sessions', coalesce(jsonb_array_length(p -> 'data' -> 'sessions'), 0)
      + coalesce((select sum((e ->> 'sessions')::integer) from jsonb_array_elements(
          case when jsonb_typeof(p -> 'history' -> 'parts') = 'array' then p -> 'history' -> 'parts' else '[]'::jsonb end) e), 0),
    'designs', coalesce(jsonb_array_length(p -> 'data' -> 'designs'), 0),
    'projects', coalesce(jsonb_array_length(p -> 'data' -> 'projects'), 0),
    'stories', coalesce(jsonb_array_length(p -> 'data' -> 'stories'), 0),
    'parts', coalesce(jsonb_array_length(case when jsonb_typeof(p -> 'history' -> 'parts') = 'array' then p -> 'history' -> 'parts' else '[]'::jsonb end), 0)
  ) end
$$;

-- True when every part the envelope names is stored for the user.
create function private.parts_present(p_uid uuid, p jsonb) returns boolean
language sql stable
security invoker
set search_path = ''
as $$
  select not exists (
    select 1 from unnest(private.envelope_part_ids(p)) as n(id)
    where not exists (select 1 from public.history_parts h where h.user_id = p_uid and h.id = n.id)
  )
$$;

-- Removes the user's parts that neither the current copy nor any backup names, once they are two days
-- old: a part uploaded just before its head (by a device still pushing) is never removed.
create function private.prune_history_parts(p_uid uuid) returns void
language sql
security invoker
set search_path = ''
as $$
  -- The named ids are read once (each payload once), not once per part (Part 9B.1 review).
  with named as (
    select n.id from public.progress p, unnest(private.envelope_part_ids(p.payload)) as n(id) where p.user_id = p_uid
    union
    select n.id from public.backups b, unnest(private.envelope_part_ids(b.payload)) as n(id) where b.user_id = p_uid
  )
  delete from public.history_parts h
  where h.user_id = p_uid
    and h.created_at < now() - interval '2 days'
    and not exists (select 1 from named where named.id = h.id)
$$;

-- What this database supports, for the client to choose its format.
create function public.sync_capabilities() returns jsonb
language sql stable
security invoker
set search_path = ''
as $$
  select private.require_first_party(); -- P8.1.1
  select jsonb_build_object('parts', true, 'headLimitBytes', 5242880, 'partLimitBytes', 4194304)
$$;

-- Stores one part. Storing a part that is already there changes nothing (the id is its content hash).
create function public.put_history_part(p_id text, p_payload jsonb) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_size integer;
begin
  perform private.require_first_party(); -- P8.1.1
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if p_id is null or p_id !~ '^[0-9a-f]{64}$' or p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or (p_payload ->> 'partFormat') is null then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  v_size := octet_length(p_payload::text);
  if v_size > 4194304 then
    raise exception 'part_too_large' using errcode = 'P0001', detail = v_size::text;
  end if;
  insert into public.history_parts (user_id, id, payload, size_bytes)
  values (v_uid, p_id, p_payload, v_size)
  on conflict (user_id, id) do nothing;
end;
$$;

-- The caller's parts among the ids given (at most 16 a call); one the caller does not hold is not returned.
create function public.get_history_parts(p_ids text[])
returns table (id text, payload jsonb)
language plpgsql stable
security invoker
set search_path = ''
as $$
begin
  perform private.require_first_party(); -- P8.1.1
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if p_ids is null or cardinality(p_ids) > 16 then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  return query select h.id, h.payload from public.history_parts h where h.user_id = auth.uid() and h.id = any (p_ids);
end;
$$;

-- Which of the given ids the caller holds (at most 1,000 a call): an upload that was interrupted goes
-- on from the parts that are missing instead of sending every part again.
create function public.held_history_parts(p_ids text[])
returns setof text
language plpgsql stable
security invoker
set search_path = ''
as $$
begin
  perform private.require_first_party(); -- P8.1.1
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if p_ids is null or cardinality(p_ids) > 1000 then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  return query select h.id from public.history_parts h where h.user_id = auth.uid() and h.id = any (p_ids);
end;
$$;

-- push_snapshot as in 20261212000000_coach_access.sql (with its first-party guard), with the additions marked 9B.1.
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
  v_backed_up boolean := false;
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
     or (p_backup_reason is not null and p_backup_reason not in ('before-conflict', 'before-format-change'))
     -- 9B.1: a format 2 head carries its manifest of parts.
     or ((p_payload ->> 'syncFormat')::integer >= 2 and jsonb_typeof(p_payload -> 'history' -> 'parts') is distinct from 'array')
     or not private.manifest_valid(p_payload) then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  v_size := octet_length(p_payload::text);
  if v_size > 5242880 then
    raise exception 'snapshot_too_large' using errcode = 'P0001', detail = v_size::text;
  end if;
  -- 9B.1: a head that names a part the account does not hold would publish an incomplete history.
  if not private.parts_present(v_uid, p_payload) then
    raise exception 'missing_part' using errcode = 'P0001';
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
    -- 9B.1: once the copy is in parts, a client that writes the whole snapshot (an older one) must not
    -- replace it. Such a client already stops after reading a format it does not know; this is the guard.
    if v_row.payload is not null and coalesce((v_row.payload ->> 'syncFormat')::integer, 1) >= 2
       and (p_payload ->> 'syncFormat')::integer < 2 then
      raise exception 'sync_format_downgrade' using errcode = 'P0001';
    end if;
    if v_row.payload is not null and v_row.payload <> p_payload
       and (p_backup_reason is not null or v_row.last_backup_at is null or v_row.last_backup_at < now() - interval '24 hours') then
      perform private.take_backup(v_row, coalesce(p_backup_reason, 'periodic'));
      v_row.last_backup_at := now();
      v_backed_up := true;
    end if;
    update public.progress p
      set revision = v_row.revision + 1, data_version = p_data_version, payload = p_payload, size_bytes = v_size,
          last_op_id = p_op_id, last_backup_at = v_row.last_backup_at
      where p.user_id = v_uid;
    v_revision := v_row.revision + 1;
    v_epoch := v_row.epoch;
  end if;

  insert into public.sync_ops (user_id, op_id, revision, epoch) values (v_uid, p_op_id, v_revision, v_epoch);
  -- 9B.1: at most once a day (with the periodic backup), parts no copy names any more are removed.
  if v_backed_up then
    perform private.prune_history_parts(v_uid);
  end if;
  return query select v_revision, v_epoch;
end;
$$;

-- restore_backup as in 20261212000000, refusing a backup whose parts are gone (9B.1).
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
  if not private.parts_present(v_uid, v_backup.payload) then
    raise exception 'missing_part' using errcode = 'P0001';
  end if;
  -- 9B.1 review: as for push_snapshot, a copy in parts is not replaced by a whole-snapshot copy, which a
  -- v3.10.0 client could then overwrite. Such a backup can still be downloaded and merged into a device.
  if v_row.payload is not null and coalesce((v_row.payload ->> 'syncFormat')::integer, 1) >= 2
     and coalesce((v_backup.payload ->> 'syncFormat')::integer, 1) < 2 then
    raise exception 'sync_format_downgrade' using errcode = 'P0001';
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

-- reset_progress as in 20261212000000; without a kept backup the parts go too (9B.1).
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
    delete from public.history_parts h where h.user_id = v_uid;
  end if;
  update public.progress p
    set revision = v_row.revision + 1, epoch = v_row.epoch + 1, payload = null, size_bytes = 0, last_op_id = null
    where p.user_id = v_uid;
  delete from public.sync_ops o where o.user_id = v_uid;
  perform public.delete_coach_context(); -- P8.1.1: the projection goes with the data
  return query select v_row.revision + 1, v_row.epoch + 1;
end;
$$;

-- delete_cloud_data as in 20261213000000_coach_sharing.sql, with the parts (9B.1).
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
  delete from public.history_parts h where h.user_id = v_uid;
  delete from public.progress p where p.user_id = v_uid;
  perform public.delete_coach_context(); -- the projection goes with the data, sharing off
  perform private.forget_coach_sharing(); -- P8.1.2: and no sharing state is kept
end;
$$;

revoke all on function private.envelope_part_ids(jsonb) from public, anon, authenticated;
revoke all on function private.parts_present(uuid, jsonb) from public, anon, authenticated;
revoke all on function private.manifest_valid(jsonb) from public, anon, authenticated;
revoke all on function private.prune_history_parts(uuid) from public, anon, authenticated;
revoke all on function public.sync_capabilities() from public, anon;
revoke all on function public.put_history_part(text, jsonb) from public, anon;
revoke all on function public.get_history_parts(text[]) from public, anon;
revoke all on function public.held_history_parts(text[]) from public, anon;
-- The invoker functions call these helpers as the caller, under RLS, as in 20261211000000.
grant execute on function private.envelope_part_ids(jsonb) to authenticated;
grant execute on function private.parts_present(uuid, jsonb) to authenticated;
grant execute on function private.manifest_valid(jsonb) to authenticated;
grant execute on function private.prune_history_parts(uuid) to authenticated;
grant execute on function public.sync_capabilities() to authenticated;
grant execute on function public.put_history_part(text, jsonb) to authenticated;
grant execute on function public.get_history_parts(text[]) to authenticated;
grant execute on function public.held_history_parts(text[]) to authenticated;
