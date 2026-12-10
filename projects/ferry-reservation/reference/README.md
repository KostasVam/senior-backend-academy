# Ferry reservation: reference

One way to meet the starter's contract. Read it after your own attempt, or when stuck; there are
other correct designs.

## Design

- **A modular monolith.** Catalogue, reservations and payments are packages of one application on
  one PostgreSQL database. A reservation, its capacity and its state change in one local
  transaction; splitting them into services would turn each of those into a distributed problem
  with nothing gained at this size.
- **Counters, changed atomically.** `sailing_inventory` keeps `held` and `confirmed` per sailing
  and category. `Inventory.hold` is one conditional statement, `update … set held = held + :q where
  … held + confirmed + :q <= capacity`: the check and the change cannot be separated, and two
  requests for the last seat are serialised by the row lock, the second seeing the first's
  change. The check constraints in the schema are a last line of defence, not the mechanism.
- **Pessimistic locking per reservation.** `confirm` and `cancel` start with
  `select … for update` on the reservation. Two operations on one reservation therefore run one
  after the other, and the second sees what the first committed: a second confirmation returns the
  booking, a second cancellation changes nothing.
- **Payment inside the lock.** The charge happens while the reservation row is locked, keyed by
  the reservation id. A concurrent confirmation waits; a retry after a crash finds the earlier
  charge. The cost: a slow provider holds a database connection and a row lock for as long as it
  takes. A production system would add a timeout and probably a `PAYMENT_PENDING` state, so the
  call happens outside the transaction.
- **Expiry from the database.** Holds carry `expires_at`; `confirm` refuses a hold whose time is up
  whether or not it was swept. The sweeper claims due holds with `for update skip locked`, so it
  never waits for, or overrides, a confirmation in progress, and two sweepers never expire the
  same hold. It releases the counters once per inventory row, in a fixed order, so two sweepers
  cannot deadlock on them. It keeps no state, so the first sweep after a restart finds everything
  that expired in between. `cancel` treats a hold whose time is up as expired, like `confirm`.
- **Time is injected.** Every time comes from the `Clock` bean; the tests move it instead of
  waiting.

## Not guaranteed

- Search results are a snapshot: a hold right after a search can still be refused.
- Expired holds keep their capacity until the next sweep (10 s by default).
- A payment approved by the provider whose confirmation then fails (a crash before the commit) is
  charged but not booked until the client retries; nothing reconciles it on its own, and nothing
  refunds a hold that expires after such a charge.
- No refunds, no booking changes, no vehicles, no multi-leg journeys, no waitlists.
- One database: its availability is the platform's availability.
