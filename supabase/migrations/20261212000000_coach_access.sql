-- Part 8.1 (P8.1.1): the authorization gate for the AI coach.
-- Design: docs/COACH_ARCHITECTURE.md (Path 3). Threats: docs/COACH_THREAT_MODEL.md (A1 to A10, T1 to T3).
-- Results: docs/AUTHORIZATION_GATE.md.
--
-- Supabase's OAuth 2.1 server issues access tokens with role `authenticated` and a `client_id` claim;
-- first-party sessions (the Academy's own sign-in) carry no `client_id`. Before this migration such a
-- token would inherit every privilege of a session. This migration:
--
-- 1. restricts `progress`, `backups` and `sync_ops` to first-party sessions with RESTRICTIVE policies;
-- 2. adds a first-party guard to every existing RPC (including the SECURITY DEFINER delete_my_account);
-- 3. adds the `coach_context` projection, which only a first-party session writes, through
--    push_coach_context, and which an allowlisted OAuth client can only read, for its own user;
-- 4. adds coach_status(), which returns only the current revision and its time;
-- 5. adds the client allowlist (private.coach_allowed_clients), managed only by the owner with SQL,
--    and the Custom Access Token Hook that sets `aud` to the allowlisted client's MCP resource URL.
--
-- First-party behaviour is unchanged: with no `client_id` every guard and policy passes.

-- ---------------------------------------------------------------------------------------------
-- The first-party test. `client_id` is the claim name Supabase documents for OAuth access tokens
-- (docs: Auth > OAuth 2.1 server > Token security and RLS). A caller is first-party only when the
-- claim is ABSENT: any value, even JSON null or an empty string, means a third-party token. With
-- no JWT at all the caller is not `authenticated` and has no grants.
-- ---------------------------------------------------------------------------------------------
create function private.require_first_party() returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id' then
    raise exception 'first_party_only' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 1. Third-party tokens get nothing from the sync tables, on any command.
-- ---------------------------------------------------------------------------------------------
create policy progress_first_party on public.progress as restrictive for all to public
  using ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')))
  with check ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')));
create policy backups_first_party on public.backups as restrictive for all to public
  using ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')))
  with check ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')));
create policy sync_ops_first_party on public.sync_ops as restrictive for all to public
  using ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')))
  with check ((select not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id')));

-- ---------------------------------------------------------------------------------------------
-- The client allowlist. Not reachable through the API (schema `private`), no grant to any API
-- role. The owner adds a row with SQL (a migration or the dashboard's SQL editor) after
-- registering the client; `resource` is the canonical MCP endpoint URL the client's tokens are
-- for (RFC 8707 / RFC 9728), which the access token hook puts in `aud`.
-- ---------------------------------------------------------------------------------------------
create table private.coach_allowed_clients (
  client_id text primary key check (char_length(client_id) between 1 and 200),
  resource text not null check (resource ~ '^https?://[^#?\s]+$' and char_length(resource) <= 500),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
revoke all on private.coach_allowed_clients from public, anon, authenticated;

-- True for a first-party session (the Academy's own status view), or for an OAuth client on the
-- allowlist. SECURITY DEFINER only to read the allowlist; it takes no argument and reads only the
-- caller's own claims.
create function private.coach_reader_allowed() returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select case
    when not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id') then true
    when jsonb_typeof(auth.jwt() -> 'client_id') is distinct from 'string' then false
    else exists (select 1 from private.coach_allowed_clients c where c.client_id = (auth.jwt() ->> 'client_id'))
  end
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. The coach projection: a minimized `sba-coach-context` built on the learner's device
--    (docs/COACH_CONTEXT_CONTRACT.md). One row per user. No DML grant to any API role: writes go
--    through push_coach_context and delete_coach_context only.
-- ---------------------------------------------------------------------------------------------
create table public.coach_context (
  user_id uuid primary key references auth.users (id) on delete cascade,
  snapshot_revision bigint not null check (snapshot_revision >= 0),
  curriculum_version text not null check (char_length(curriculum_version) between 1 and 80),
  schema_version integer not null check (schema_version >= 1),
  generated_at timestamptz not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 262144),
  updated_at timestamptz not null default now()
);
alter table public.coach_context enable row level security;
revoke all on public.coach_context from anon, authenticated, public;
-- SELECT only, and only the caller's own row, for a first-party session or an allowlisted client.
-- (A non-allowlisted OAuth client reads nothing.) There is no INSERT, UPDATE or DELETE grant.
grant select on public.coach_context to authenticated;
create policy coach_context_reader on public.coach_context for select to authenticated
  using (user_id = (select auth.uid()) and (select private.coach_reader_allowed()));

-- Writes the caller's projection. First-party only: calling it is how the Academy says sharing is
-- on (settings.coach.shareWithConnector); switching sharing off calls delete_coach_context.
-- SECURITY DEFINER because no API role may write the table directly. It takes no user id; the row
-- is always auth.uid()'s. Raises: first_party_only, not_authenticated, invalid_payload,
-- context_too_large.
create function public.push_coach_context(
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
begin
  perform private.require_first_party();
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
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
     -- Only the contract's top-level keys (src/domain/coach/schema.ts); anything else, such as a
     -- raw snapshot's `data` or `tombstones`, is refused.
     or exists (
       select 1 from jsonb_object_keys(p_payload) k
       where k not in ('format', 'schemaVersion', 'metadata', 'preferences', 'evidence', 'activity',
                       'recommendations', 'untrusted')
     ) then
    raise exception 'invalid_payload' using errcode = 'P0001';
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

-- Deletes the caller's projection (sharing switched off). First-party only.
create function public.delete_coach_context() returns void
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
  delete from public.coach_context c where c.user_id = v_uid;
end;
$$;

-- The caller's own projection, for an allowlisted OAuth client or a first-party session. Security
-- invoker: RLS (coach_context_reader) applies as well as the explicit check. Raises
-- client_not_allowed for an OAuth client that is not on the allowlist.
create function public.get_coach_context()
returns table (snapshot_revision bigint, curriculum_version text, schema_version integer, generated_at timestamptz,
               payload jsonb, updated_at timestamptz)
language plpgsql stable
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if not private.coach_reader_allowed() then
    raise exception 'client_not_allowed' using errcode = '42501';
  end if;
  return query
    select c.snapshot_revision, c.curriculum_version, c.schema_version, c.generated_at, c.payload, c.updated_at
    from public.coach_context c where c.user_id = auth.uid();
end;
$$;

-- 4. Only the current cloud revision and its time, for freshness checks. Nothing else of the
-- snapshot. SECURITY DEFINER because `progress` is first-party only; it reads only auth.uid()'s row.
-- A third-party caller gets a row only while sharing is on, that is, while a coach_context row
-- exists for the user: with sharing off it learns nothing, not even that the user syncs.
create function public.coach_status()
returns table (revision bigint, updated_at timestamptz)
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if not private.coach_reader_allowed() then
    raise exception 'client_not_allowed' using errcode = '42501';
  end if;
  return query select p.revision, p.updated_at from public.progress p
    where p.user_id = v_uid
      and (not (coalesce(auth.jwt(), '{}'::jsonb) ? 'client_id') or exists (select 1 from public.coach_context c where c.user_id = v_uid));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Custom Access Token Hook (audience binding). Enabled locally in config.jsonc; in production
-- only if the owner enables it in the dashboard (P8.1.5). For a token issued to an allowlisted
-- client it replaces `aud` with that client's resource URL. Every other token, first-party
-- sessions included, is returned unchanged. Any error inside it returns the event unchanged, so it
-- cannot break a sign-in; such a token keeps aud=authenticated, which the MCP function refuses.
-- ---------------------------------------------------------------------------------------------
create function private.coach_access_token_hook(event jsonb) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_client text;
  v_resource text;
begin
  -- First-party (claim absent), or a client_id that is not a string: unchanged.
  if jsonb_typeof(event -> 'claims' -> 'client_id') is distinct from 'string' then
    return event;
  end if;
  v_client := event -> 'claims' ->> 'client_id';
  select c.resource into v_resource from private.coach_allowed_clients c where c.client_id = v_client;
  if v_resource is null then
    return event;
  end if;
  return jsonb_set(event, '{claims,aud}', to_jsonb(v_resource));
exception when others then
  return event;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. The existing RPCs, re-created with identical signatures. Each body is the original from
-- 20261211000000_progress_sync.sql with only the lines marked `-- P8.1.1` added: the first-party
-- guard as the first statement, and in reset_progress and delete_cloud_data the projection's
-- deletion. CREATE OR REPLACE keeps the existing grants.
-- ---------------------------------------------------------------------------------------------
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

create or replace function public.pull_snapshot()
returns table (revision bigint, epoch integer, data_version integer, payload jsonb, updated_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select private.require_first_party(); -- P8.1.1
  select p.revision, p.epoch, p.data_version, p.payload, p.updated_at
  from public.progress p where p.user_id = auth.uid()
$$;

create or replace function public.list_backups()
returns table (id uuid, revision bigint, epoch integer, data_version integer, reason text, counts jsonb, size_bytes integer, created_at timestamptz)
language sql stable
security invoker
set search_path = ''
as $$
  select private.require_first_party(); -- P8.1.1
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
  select private.require_first_party(); -- P8.1.1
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
  perform public.delete_coach_context(); -- P8.1.1: the projection goes with the data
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
  perform private.require_first_party(); -- P8.1.1
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  delete from auth.users u where u.id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges. Functions in `private` get EXECUTE for PUBLIC by default, so revoke first.
-- ---------------------------------------------------------------------------------------------
revoke all on function private.require_first_party() from public, anon, authenticated;
revoke all on function private.coach_reader_allowed() from public, anon, authenticated;
revoke all on function private.coach_access_token_hook(jsonb) from public, anon, authenticated;
revoke all on function public.push_coach_context(jsonb, bigint, text, integer, timestamptz) from public, anon;
revoke all on function public.delete_coach_context() from public, anon;
revoke all on function public.get_coach_context() from public, anon;
revoke all on function public.coach_status() from public, anon;

-- Called as the caller from the RPCs and the coach_context policy; not exposed through the API.
grant execute on function private.require_first_party() to authenticated;
grant execute on function private.coach_reader_allowed() to authenticated;
grant execute on function public.push_coach_context(jsonb, bigint, text, integer, timestamptz) to authenticated;
grant execute on function public.delete_coach_context() to authenticated;
grant execute on function public.get_coach_context() to authenticated;
grant execute on function public.coach_status() to authenticated;

-- The Auth server runs the hook as supabase_auth_admin; it needs the allowlist and nothing else.
grant usage on schema private to supabase_auth_admin;
grant execute on function private.coach_access_token_hook(jsonb) to supabase_auth_admin;
grant select on private.coach_allowed_clients to supabase_auth_admin;
