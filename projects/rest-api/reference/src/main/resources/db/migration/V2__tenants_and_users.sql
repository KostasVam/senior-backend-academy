-- Stage tenant-isolation. V1 stays exactly as it was applied (Flyway would refuse to start if its
-- checksum changed); this file changes the schema from there.
--
-- Every item now belongs to a tenant, and the asset tag is unique within a tenant, not across
-- all of them: a global unique constraint would let one tenant block a tag for every other
-- tenant, and tell it that another tenant already uses that tag.

create table tenant (
    id   bigint       primary key,
    code varchar(40)  not null,
    name varchar(100) not null,
    constraint tenant_code_key unique (code)
);

-- Fixed ids: the X-Test-User stub (web/TestUserStub.java) maps its test users to these ids. In
-- a real system the tenant would come from a verified token claim or a membership lookup.
insert into tenant (id, code, name) values
    (1, 'acme', 'Acme'),
    (2, 'globex', 'Globex');

-- Expand, backfill, then tighten. Rows written before this migration (only local data: the
-- tests start from an empty table) are given to acme; a real system decides each row's owner
-- before the column becomes required, and backfills a large table in batches.
alter table equipment add column tenant_id bigint references tenant (id);
update equipment set tenant_id = 1 where tenant_id is null;
alter table equipment alter column tenant_id set not null;

alter table equipment drop constraint equipment_asset_tag_key;
alter table equipment add constraint equipment_tenant_asset_tag_key unique (tenant_id, asset_tag);

-- Every list query now starts with the tenant. The new unique constraint indexes
-- (tenant_id, asset_tag) for the unfiltered list; this index serves the filtered ones.
drop index equipment_category_status_idx;
create index equipment_tenant_category_status_idx on equipment (tenant_id, category_id, status, asset_tag);

-- User accounts of a tenant. Only a password hash is stored, in Spring Security's
-- "{id}hash" format, so that the algorithm can change later without a migration.
create table app_user (
    id            uuid         primary key,
    tenant_id     bigint       not null references tenant (id),
    username      varchar(40)  not null,
    password_hash varchar(255) not null,
    created_at    timestamptz  not null,
    constraint app_user_tenant_username_key unique (tenant_id, username)
);
