-- Part 8.1 (P8.1.2, review fix): sharing with the AI connector is a server-side state per user.
--
-- Before this migration, "sharing on" existed only as a device setting (settings.coach.
-- shareWithConnector, not synced). A push from another device, from another tab with stale
-- settings, or a request whose response was lost could land after delete_coach_context and
-- recreate the projection the learner had just switched off. Now:
--
-- - public.coach_sharing holds, per user, whether sharing is on. A missing row means off.
-- - enable_coach_sharing(p_consent_at) (first-party only) switches it on; the Academy calls it once,
--   when the learner turns sharing on, with the time they agreed. It refuses (`stale_consent`) a
--   consent given before sharing was last switched off (more than a minute of clock skew before), so
--   an old, delayed or replayed enable cannot switch sharing back on. Switching on records the
--   learner's current cloud revision as a floor: a push from an older revision (a request sent
--   before sharing was switched off and delivered late) is refused after switching on again.
-- - delete_coach_context() switches it off and deletes the projection in one transaction.
-- - push_coach_context() refuses with `sharing_off` unless sharing is on, and with
--   `stale_context_revision` when the stored projection is from a newer snapshot revision. It locks
--   the sharing row first, so a push and a switch-off are serialized: a push that commits after the
--   switch-off sees it.
-- - reset_progress() switches sharing off (through delete_coach_context, unchanged); delete_cloud_data()
--   and account deletion (cascade) remove the sharing row.
--
-- Same patterns as 20261212000000_coach_access.sql: SECURITY DEFINER with search_path = '', the
-- first-party guard, no table grant to any API role, EXECUTE only for `authenticated`.

-- ---------------------------------------------------------------------------------------------
-- 1. The sharing state. No grant to any API role: only the functions below read or write it.
-- ---------------------------------------------------------------------------------------------
create table public.coach_sharing (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null,
  changed_at timestamptz not null default now(),
  -- The cloud revision when sharing was last switched on: no older projection is accepted.
  floor_revision bigint not null default 0 check (floor_revision >= 0)
);
alter table public.coach_sharing enable row level security;
revoke all on public.coach_sharing from anon, authenticated, public;

-- ---------------------------------------------------------------------------------------------
-- 2. Switching on. First-party only: an OAuth client can never switch sharing on.
-- ---------------------------------------------------------------------------------------------
create function public.enable_coach_sharing(p_consent_at timestamptz) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.coach_sharing;
  v_floor bigint;
begin
  perform private.require_first_party();
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if p_consent_at is null then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  select * into v_row from public.coach_sharing s where s.user_id = v_uid for update;
  if found and v_row.enabled then
    return; -- already on: nothing changes, the floor stays
  end if;
  -- Consent given before the last switch-off (allowing a minute of device clock skew) is stale.
  if found and v_row.changed_at > p_consent_at + interval '1 minute' then
    raise exception 'stale_consent' using errcode = 'P0001';
  end if;
  v_floor := coalesce((select p.revision from public.progress p where p.user_id = v_uid), 0);
  insert into public.coach_sharing as s (user_id, enabled, changed_at, floor_revision)
    values (v_uid, true, now(), v_floor)
  on conflict (user_id) do update set enabled = true, changed_at = now(), floor_revision = excluded.floor_revision;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Switching off: sharing off and the projection deleted, in one transaction. reset_progress()
--    and delete_cloud_data() call this, so a reset also switches sharing off.
-- ---------------------------------------------------------------------------------------------
create or replace function public.delete_coach_context() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  perform private.require_first_party();
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- The upsert takes the row lock that push_coach_context waits for.
  insert into public.coach_sharing as s (user_id, enabled, changed_at) values (v_uid, false, now())
  on conflict (user_id) do update set enabled = false, changed_at = now();
  delete from public.coach_context c where c.user_id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Writing the projection: as in 20261212000000, plus the sharing check, monotonic revisions and
--    the floor set when sharing was switched on. Raises: first_party_only, not_authenticated,
--    sharing_off, invalid_payload, context_too_large, stale_context_revision.
-- ---------------------------------------------------------------------------------------------
create or replace function public.push_coach_context(
  p_payload jsonb,
  p_snapshot_revision bigint,
  p_curriculum_version text,
  p_schema_version integer,
  p_generated_at timestamptz
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_size integer;
  v_enabled boolean;
  v_floor bigint;
  v_stored bigint;
begin
  perform private.require_first_party();
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  -- Serialized with delete_coach_context and enable_coach_sharing by the row lock.
  select s.enabled, s.floor_revision into v_enabled, v_floor from public.coach_sharing s where s.user_id = v_uid for update;
  if v_enabled is distinct from true then
    raise exception 'sharing_off' using errcode = 'P0001';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  v_size := octet_length(p_payload::text);
  if v_size > 262144 then
    raise exception 'context_too_large' using errcode = 'P0001', detail = v_size::text;
  end if;
  if (p_payload ->> 'format') is distinct from 'sba-coach-context'
     or jsonb_typeof(p_payload -> 'schemaVersion') is distinct from 'number'
     or (p_payload ->> 'schemaVersion') is distinct from p_schema_version::text
     or p_schema_version is distinct from 1
     or p_snapshot_revision is null or p_snapshot_revision < 0
     or p_curriculum_version is null or char_length(p_curriculum_version) not between 1 and 80
     or p_generated_at is null
     or jsonb_typeof(p_payload -> 'metadata') is distinct from 'object'
     or exists (
       select 1 from jsonb_object_keys(p_payload) k
       where k not in ('format', 'schemaVersion', 'metadata', 'preferences', 'evidence', 'activity',
                       'recommendations', 'untrusted')
     ) then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  -- Monotonic: an older snapshot never replaces a newer projection. The same revision may be
  -- shared again (a new study day changes the plan).
  select c.snapshot_revision into v_stored from public.coach_context c where c.user_id = v_uid;
  if v_stored is not null and p_snapshot_revision < v_stored then
    raise exception 'stale_context_revision' using errcode = 'P0001', detail = v_stored::text;
  end if;
  -- Older than the cloud revision when sharing was switched on: sent before a switch-off, delivered late.
  if p_snapshot_revision < v_floor then
    raise exception 'stale_context_revision' using errcode = 'P0001', detail = v_floor::text;
  end if;
  insert into public.coach_context as c
    (user_id, snapshot_revision, curriculum_version, schema_version, generated_at, payload, updated_at)
  values (v_uid, p_snapshot_revision, p_curriculum_version, p_schema_version, p_generated_at, p_payload, now())
  on conflict (user_id) do update
    set snapshot_revision = excluded.snapshot_revision, curriculum_version = excluded.curriculum_version,
        schema_version = excluded.schema_version, generated_at = excluded.generated_at,
        payload = excluded.payload, updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. delete_cloud_data(): as in 20261212000000, and the sharing row goes too.
-- ---------------------------------------------------------------------------------------------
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

-- delete_cloud_data is security invoker and the table has no grant: removing the row needs a definer.
create function private.forget_coach_sharing() returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.coach_sharing s where s.user_id = auth.uid();
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges. Functions get EXECUTE for PUBLIC by default, so revoke first.
-- ---------------------------------------------------------------------------------------------
revoke all on function public.enable_coach_sharing(timestamptz) from public, anon;
revoke all on function private.forget_coach_sharing() from public, anon, authenticated;
grant execute on function public.enable_coach_sharing(timestamptz) to authenticated;
-- Called as the caller from delete_cloud_data (security invoker); not reachable through the API
-- (schema `private` is not exposed).
grant execute on function private.forget_coach_sharing() to authenticated;
