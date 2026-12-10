-- Catalogue: ports, vessels, routes and sailings. Capacity is counted per category (a seat in the
-- lounge, a berth in a cabin), not per physical seat.
create table port (
    code char(3) primary key,
    name text not null
);

create table vessel (
    code text primary key,
    name text not null
);

create table route (
    code text primary key,
    origin char(3) not null references port,
    destination char(3) not null references port,
    check (origin <> destination)
);

create table sailing (
    id uuid primary key,
    route_code text not null references route,
    vessel_code text not null references vessel,
    departs_at timestamptz not null,
    arrives_at timestamptz not null,
    check (arrives_at > departs_at)
);

create index sailing_by_route_and_departure on sailing (route_code, departs_at);

-- One row per sailing and category. held counts capacity in live holds, confirmed in bookings.
-- The check constraints are a last line of defence: the application must keep the invariant
-- itself, and a violation here is a bug, reported as an error.
create table sailing_inventory (
    sailing_id uuid not null references sailing,
    category text not null check (category in ('SEAT', 'CABIN')),
    capacity int not null check (capacity >= 0),
    held int not null default 0 check (held >= 0),
    confirmed int not null default 0 check (confirmed >= 0),
    fare_cents bigint not null check (fare_cents >= 0),
    primary key (sailing_id, category),
    check (held + confirmed <= capacity)
);

-- A reservation holds capacity until it expires, and keeps it once confirmed.
create table reservation (
    id uuid primary key,
    sailing_id uuid not null,
    category text not null,
    quantity int not null check (quantity between 1 and 9),
    amount_cents bigint not null check (amount_cents >= 0),
    status text not null check (status in ('HELD', 'CONFIRMED', 'CANCELLED', 'EXPIRED')),
    created_at timestamptz not null,
    expires_at timestamptz not null,
    confirmed_at timestamptz,
    cancelled_at timestamptz,
    booking_reference text unique,
    charge_id text,
    foreign key (sailing_id, category) references sailing_inventory,
    check ((status = 'CONFIRMED') = (booking_reference is not null and confirmed_at is not null)
           or status = 'CANCELLED')
);

-- The sweeper's query: live holds by expiry time.
create index reservation_due on reservation (expires_at) where status = 'HELD';
create index reservation_by_sailing on reservation (sailing_id, category);

-- Fictional passengers: a name only. No real passenger data belongs here.
create table passenger (
    reservation_id uuid not null references reservation,
    position int not null,
    name text not null,
    primary key (reservation_id, position)
);
