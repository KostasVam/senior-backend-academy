# Read the counters, then write the computed value

`Inventory.hold` reads `held`, checks in Java that enough is free, and writes `held = <what it read
+ quantity>`. Two requests for the last seat both read `held = 0`, both decide there is room, and
both write `held = 1`: two reservations, one counted. The second write silently overwrites the
first (a lost update), so even the database's `held + confirmed <= capacity` check cannot see it.
A conditional `update … set held = held + :q where … held + confirmed + :q <= capacity` makes the
check and the change one atomic step; `select … for update` before the check would also work.

Rejected by `ConcurrencyTest.twoTravellersCompeteForTheLastSeat`, which holds the inventory row
until both requests have read it and are waiting to write.
