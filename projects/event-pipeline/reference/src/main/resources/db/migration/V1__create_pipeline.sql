-- Producer side: the business table and the outbox, written in one transaction.
create table customer_order (
    id           uuid primary key,
    customer_id  varchar(64) not null,
    amount_cents bigint      not null check (amount_cents > 0),
    status       varchar(16) not null check (status in ('PLACED', 'CANCELLED')),
    created_at   timestamptz not null default now()
);

-- One row per event, in the order the events happened (id). The relay publishes PENDING rows in
-- id order and marks them PUBLISHED, or FAILED after too many attempts.
create table outbox (
    id           bigserial primary key,
    event_id     uuid         not null unique,
    aggregate_id varchar(64)  not null,
    event_type   varchar(64)  not null,
    payload      text         not null,
    status       varchar(16)  not null default 'PENDING' check (status in ('PENDING', 'PUBLISHED', 'FAILED')),
    attempts     int          not null default 0,
    last_error   varchar(500),
    created_at   timestamptz  not null default now(),
    published_at timestamptz
);
create index outbox_pending on outbox (id) where status = 'PENDING';

-- Consumer side: the loyalty service's own tables. In production they would be in its own
-- database; here they share the server, but no transaction touches both sides.
create table processed_event (
    event_id     uuid primary key,
    processed_at timestamptz not null default now()
);

create table loyalty_account (
    customer_id varchar(64) primary key,
    points      bigint      not null
);
