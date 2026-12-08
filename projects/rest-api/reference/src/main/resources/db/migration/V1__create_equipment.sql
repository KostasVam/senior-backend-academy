-- The schema of the equipment API. Flyway applies it once and records it in
-- flyway_schema_history; later changes go in new files (V2__..., V3__...), never in this one.
--
-- The database enforces what must hold whatever code writes to it: unique asset tags, a known
-- category, a known status and a quantity that is never negative. The application validates
-- the same rules first, to give clear 400 and 409 responses.

create table category (
    id   bigint generated always as identity primary key,
    code varchar(40)  not null,
    name varchar(100) not null,
    constraint category_code_key unique (code)
);

insert into category (code, name) values
    ('laptop', 'Laptops'),
    ('monitor', 'Monitors'),
    ('tool', 'Tools');

create table equipment (
    id          uuid         primary key,
    asset_tag   varchar(32)  not null,
    name        varchar(200) not null,
    category_id bigint       not null references category (id),
    status      varchar(16)  not null,
    quantity    integer      not null,
    version     bigint       not null,
    created_at  timestamptz  not null,
    updated_at  timestamptz  not null,
    constraint equipment_asset_tag_key unique (asset_tag),
    constraint equipment_status_check check (status in ('ACTIVE', 'RETIRED')),
    constraint equipment_quantity_check check (quantity >= 0)
);

-- Lists are filtered by category and status and ordered by asset tag. The unique constraint
-- already indexes asset_tag; this index serves the filtered lists.
create index equipment_category_status_idx on equipment (category_id, status, asset_tag);
