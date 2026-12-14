-- Lab 8 reconciliation: charges the payment provider made that the restored database has no confirmed booking
-- for. The provider's export is loaded into provider_charge(idempotency_key, amount_cents) first; the platform
-- charges with the key 'reservation-' followed by the reservation id. Each row returned is a customer who paid
-- and, as far as the restored database knows, has no ticket.
select c.idempotency_key, c.amount_cents
from provider_charge c
left join reservation r
       on 'reservation-' || r.id::text = c.idempotency_key and r.status = 'CONFIRMED'
where r.id is null
order by c.idempotency_key;
