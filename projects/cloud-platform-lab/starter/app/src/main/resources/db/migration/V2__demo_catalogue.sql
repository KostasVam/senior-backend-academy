-- A small fictional catalogue for trying the API by hand. The ports are real places; the vessels,
-- timetable, capacities and fares are invented. The sailings are created for the 14 days after
-- this migration runs, so a database created today has sailings to search. The tests create
-- sailings of their own.
insert into port (code, name) values
    ('PIR', 'Piraeus'),
    ('HER', 'Heraklion'),
    ('JTR', 'Santorini (Thira)'),
    ('JMK', 'Mykonos');

insert into vessel (code, name) values
    ('ACV', 'Academy Voyager'),
    ('ACM', 'Academy Meltemi');

insert into route (code, origin, destination) values
    ('PIR-HER', 'PIR', 'HER'),
    ('HER-PIR', 'HER', 'PIR'),
    ('PIR-JTR', 'PIR', 'JTR'),
    ('PIR-JMK', 'PIR', 'JMK');

insert into sailing (id, route_code, vessel_code, departs_at, arrives_at)
select md5(r.code || d::text)::uuid, r.code, r.vessel,
       date_trunc('day', now()) + d * interval '1 day' + r.departs,
       date_trunc('day', now()) + d * interval '1 day' + r.departs + r.takes
from (values ('PIR-HER', 'ACV', interval '21 hours', interval '9 hours'),
             ('HER-PIR', 'ACV', interval '9 hours', interval '9 hours'),
             ('PIR-JTR', 'ACM', interval '7 hours 30 minutes', interval '7 hours 45 minutes'),
             ('PIR-JMK', 'ACM', interval '17 hours', interval '5 hours 30 minutes'))
     as r(code, vessel, departs, takes),
     generate_series(1, 14) as d;

insert into sailing_inventory (sailing_id, category, capacity, fare_cents)
select s.id, c.category, c.capacity, c.fare_cents
from sailing s,
     (values ('SEAT', 400, 4250), ('CABIN', 60, 11900)) as c(category, capacity, fare_cents);
