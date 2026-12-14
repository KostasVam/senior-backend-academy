-- Lab 8 correctness check: every row returned is a violation. A database that starts and answers is not yet a
-- correct database; run this after every restore, before letting traffic in.

-- 1. The inventory's confirmed count equals the confirmed reservations' passengers, per sailing and category.
select 'confirmed count differs' as violation, i.sailing_id, i.category,
       i.confirmed as recorded, coalesce(r.quantity, 0) as from_reservations
from sailing_inventory i
left join (select sailing_id, category, sum(quantity) as quantity
           from reservation where status = 'CONFIRMED' group by sailing_id, category) r
       on r.sailing_id = i.sailing_id and r.category = i.category
where i.confirmed <> coalesce(r.quantity, 0)

union all

-- 2. The inventory's held count equals the live holds' passengers.
select 'held count differs', i.sailing_id, i.category, i.held, coalesce(r.quantity, 0)
from sailing_inventory i
left join (select sailing_id, category, sum(quantity) as quantity
           from reservation where status = 'HELD' group by sailing_id, category) r
       on r.sailing_id = i.sailing_id and r.category = i.category
where i.held <> coalesce(r.quantity, 0)

union all

-- 3. A confirmed booking was paid for: it has a charge.
select 'confirmed without a charge', r.sailing_id, r.category, r.quantity, 0
from reservation r
where r.status = 'CONFIRMED' and r.charge_id is null

union all

-- 4. Each reservation has exactly as many passengers as its quantity.
select 'passenger count differs', r.sailing_id, r.category, r.quantity, count(p.position)::int
from reservation r
left join passenger p on p.reservation_id = r.id
group by r.id, r.sailing_id, r.category, r.quantity
having count(p.position) <> r.quantity;
