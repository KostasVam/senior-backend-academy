-- Part 6.1 (P6.1.3): cloud storage for optional progress sync.
-- Design: docs/SYNC_ARCHITECTURE.md, sections 8 and 9. Threat model: docs/SYNC_THREAT_MODEL.md.
--
-- The database stores opaque, versioned envelopes per user and enforces ownership, revision
-- order, size and backup retention. It runs no learning algorithm.

-- Nothing created below is reachable unless granted explicitly.
alter default privileges in schema public revoke all on tables from anon, authenticated, public;
alter default privileges in schema public revoke all on sequences from anon, authenticated, public;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

-- Helpers that are not part of the API live in a schema PostgREST does not expose.
create schema private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- One row per user: the current snapshot.
create table public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Increases by exactly one with every write, across epochs.
  revision bigint not null check (revision >= 1),
  -- Advanced by a reset; a device with an older epoch must not sync automatically.
  epoch integer not null default 1 check (epoch >= 1),
  data_version integer not null check (data_version >= 1),
  -- The envelope {syncFormat, dataVersion, data, tombstones}; null after a reset.
  payload jsonb check (payload is null or jsonb_typeof(payload) = 'object'),
  size_bytes integer not null check (size_bytes between 0 and 5242880),
  last_op_id uuid,
  last_backup_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Bounded history of earlier snapshots (at most 7, at most 30 days; the newest is always kept).
create table public.backups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  revision bigint not null,
  epoch integer not null,
  data_version integer not null,
  payload jsonb,
  size_bytes integer not null check (size_bytes between 0 and 5242880),
  reason text not null check (reason in ('periodic', 'before-conflict', 'before-reset', 'before-restore')),
  counts jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index backups_user_created on public.backups (user_id, created_at desc);

-- Committed operation ids, so that retrying a push whose response was lost does not apply it twice.
create table public.sync_ops (
  user_id uuid not null references auth.users (id) on delete cascade,
  op_id uuid not null,
  revision bigint not null,
  epoch integer not null,
  created_at timestamptz not null default now(),
  primary key (user_id, op_id)
);
create index sync_ops_user_created on public.sync_ops (user_id, created_at desc);

alter table public.progress enable row level security;
alter table public.backups enable row level security;
alter table public.sync_ops enable row level security;

-- Ownership is the authenticated user id from the JWT, never a value the client sends.
create policy progress_owner on public.progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy backups_owner on public.backups for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy sync_ops_owner on public.sync_ops for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.progress, public.backups, public.sync_ops from anon, authenticated, public;
-- The functions below are security invoker, so they run with these privileges and under RLS.
grant select, insert, update, delete on public.progress to authenticated;
grant select, insert, delete on public.backups to authenticated;
grant select, insert, delete on public.sync_ops to authenticated;

-- Even a direct write (bypassing the functions) cannot move a row backwards, change its owner,
-- downgrade its data version or set its own timestamp.
create function private.progress_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if new.revision <> 1 then
      raise exception 'stale_revision' using errcode = 'P0001', detail = 'A new progress row starts at revision 1.';
    end if;
    return new;
  end if;
  if new.user_id <> old.user_id then
    raise exception 'owner_change' using errcode = 'P0001';
  end if;
  if new.revision <> old.revision + 1 then
    raise exception 'stale_revision' using errcode = 'P0001';
  end if;
  if new.epoch < old.epoch then
    raise exception 'epoch_mismatch' using errcode = 'P0001';
  end if;
  if new.data_version < old.data_version then
    raise exception 'data_version_downgrade' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger progress_guard before insert or update on public.progress
  for each row execute function private.progress_guard();

-- Counts shown in the backup list; computed from the envelope, never trusted from the client.
create function private.envelope_counts(p jsonb) returns jsonb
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

-- Copies the current row to the backup history.
create function private.take_backup(p_row public.progress, p_reason text) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.backups (user_id, revision, epoch, data_version, payload, size_bytes, reason, counts)
  values (p_row.user_id, p_row.revision, p_row.epoch, p_row.data_version, p_row.payload, p_row.size_bytes, p_reason,
          private.envelope_counts(p_row.payload));
end;
$$;

-- Retention, applied after every insert whatever its path, so that even direct inserts stay
-- bounded: at most 7 backups and at most 30 days, but never the newest one; at most 50 operation ids.
create function private.prune_backups() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.backups b
  where b.user_id = new.user_id
    and b.id <> (select n.id from public.backups n where n.user_id = new.user_id order by n.created_at desc, n.revision desc limit 1)
    and (b.created_at < now() - interval '30 days'
         or b.id not in (select k.id from public.backups k where k.user_id = new.user_id order by k.created_at desc, k.revision desc limit 7));
  return null;
end;
$$;
create trigger prune_backups after insert on public.backups
  for each row execute function private.prune_backups();

create function private.prune_sync_ops() returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.sync_ops o
  where o.user_id = new.user_id
    and o.op_id not in (select k.op_id from public.sync_ops k where k.user_id = new.user_id order by k.created_at desc limit 50);
  return null;
end;
$$;
create trigger prune_sync_ops after insert on public.sync_ops
  for each row execute function private.prune_sync_ops();

-- The compare-and-swap write. Raises:
--   not_authenticated, invalid_payload, snapshot_too_large, stale_revision, epoch_mismatch,
--   data_version_downgrade.
-- Retrying with an op_id that already committed returns that commit instead of writing again.
create function public.push_snapshot(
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

create function public.pull_snapshot()
returns table (revision bigint, epoch integer, data_version integer, payload jsonb, updated_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select p.revision, p.epoch, p.data_version, p.payload, p.updated_at
  from public.progress p where p.user_id = auth.uid()
$$;

create function public.list_backups()
returns table (id uuid, revision bigint, epoch integer, data_version integer, reason text, counts jsonb, size_bytes integer, created_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select b.id, b.revision, b.epoch, b.data_version, b.reason, b.counts, b.size_bytes, b.created_at
  from public.backups b where b.user_id = auth.uid()
  order by b.created_at desc, b.revision desc
$$;

create function public.get_backup(p_id uuid)
returns table (id uuid, revision bigint, epoch integer, data_version integer, payload jsonb, created_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select b.id, b.revision, b.epoch, b.data_version, b.payload, b.created_at
  from public.backups b where b.user_id = auth.uid() and b.id = p_id
$$;

-- Commits a backup as a new revision of the current epoch, after backing up the current snapshot.
create function public.restore_backup(p_id uuid, p_expected_revision bigint, p_op_id uuid)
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

-- Resets cloud learning progress: advances the epoch so that stale devices stop syncing
-- automatically, empties the snapshot, and either keeps a final backup or deletes all backups.
create function public.reset_progress(p_expected_epoch integer, p_keep_backup boolean)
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

-- Deletes the caller's cloud progress, backups and operation records. The account remains.
create function public.delete_cloud_data() returns void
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

-- Deletes the caller's own account; the foreign keys remove all their rows.
-- SECURITY DEFINER is required because authenticated users have no privilege on auth.users.
-- It is safe because: it takes no argument, deletes only the row whose id is auth.uid(), uses an
-- empty search_path with schema-qualified names, and only authenticated users may execute it.
-- Issued access tokens stay valid until they expire (at most jwt_expiry), but every table above
-- is empty for that user by then, and refresh tokens are deleted with the user.
create function public.delete_my_account() returns void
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

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.push_snapshot(bigint, integer, uuid, integer, jsonb, text) from public, anon;
revoke all on function public.pull_snapshot() from public, anon;
revoke all on function public.list_backups() from public, anon;
revoke all on function public.get_backup(uuid) from public, anon;
revoke all on function public.restore_backup(uuid, bigint, uuid) from public, anon;
revoke all on function public.reset_progress(integer, boolean) from public, anon;
revoke all on function public.delete_cloud_data() from public, anon;
revoke all on function public.delete_my_account() from public, anon;

-- The invoker functions call these helpers as the caller. They are not exposed through the API
-- (the private schema is not in PostgREST's schemas), and RLS limits them to the caller's rows.
grant execute on function private.envelope_counts(jsonb) to authenticated;
grant execute on function private.take_backup(public.progress, text) to authenticated;
grant execute on function public.push_snapshot(bigint, integer, uuid, integer, jsonb, text) to authenticated;
grant execute on function public.pull_snapshot() to authenticated;
grant execute on function public.list_backups() to authenticated;
grant execute on function public.get_backup(uuid) to authenticated;
grant execute on function public.restore_backup(uuid, bigint, uuid) to authenticated;
grant execute on function public.reset_progress(integer, boolean) to authenticated;
grant execute on function public.delete_cloud_data() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
