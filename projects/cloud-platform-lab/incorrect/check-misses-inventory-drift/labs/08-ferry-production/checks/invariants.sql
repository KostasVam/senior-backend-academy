-- Lab 8 correctness check: every row returned is a violation. A database that starts and answers is not yet a
-- correct database; run this after every restore, before letting traffic in.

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
