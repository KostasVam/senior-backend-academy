-- Part 9B (P9B.9): coach context schema version 2.
--
-- push_coach_context accepts schema versions 1 and 2. Version 2 is a superset of version 1 with the
-- same top-level keys (docs/COACH_CONTEXT_CONTRACT.md), so the key allowlist is unchanged. A
-- well-formed payload of any other version is refused with its own error, unsupported_schema_version,
-- so that the client can tell it from a malformed payload. Everything else is as in
-- 20261213000000_coach_sharing.sql: the function body is that one with the version check changed.
--
-- No table changes: coach_context.schema_version already allows any version from 1 (check >= 1).
-- Stored version 1 rows stay as they are and stay readable by the updated academy-mcp function.
-- Rollback: supabase/rollback/part9b_coach_v2_down.sql. Order of deployment and rollback:
-- docs/PRODUCTION_CHANGE_SET_9B.md. NOT APPLIED TO PRODUCTION without the owner's approval.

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
  -- Part 9B: versions 1 and 2 are accepted. Another version has its own error, so that a client
  -- can tell "this server does not know that version" from a malformed payload and fall back.
  if p_schema_version is not null and p_schema_version not in (1, 2)
     and (p_payload ->> 'format') is not distinct from 'sba-coach-context'
     and (p_payload ->> 'schemaVersion') is not distinct from p_schema_version::text then
    raise exception 'unsupported_schema_version' using errcode = 'P0001', detail = p_schema_version::text;
  end if;
  if (p_payload ->> 'format') is distinct from 'sba-coach-context'
     or jsonb_typeof(p_payload -> 'schemaVersion') is distinct from 'number'
     or (p_payload ->> 'schemaVersion') is distinct from p_schema_version::text
     or p_schema_version not in (1, 2)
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
