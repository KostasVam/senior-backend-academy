# Change the counters in their own transaction

`Inventory` runs with `REQUIRES_NEW`: each counter change commits at once, separately from the
reservation it belongs to. When the reservation's transaction then rolls back (a later failure, a
timeout, a crash before the commit), the capacity stays held with no reservation holding it, and
nothing will ever return it. The counters and the reservations must change in one transaction;
`MANDATORY` makes the inventory refuse to run outside one.

Rejected by `RecoveryTest.aHoldRolledBackBeforeItsCommitLeavesNothingHeld`.
