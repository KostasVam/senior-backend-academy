# The outbox row in its own transaction

`Outbox.append` uses `REQUIRES_NEW`, so the event is committed in a separate transaction before
the order's transaction ends. When the order's transaction rolls back, the event stays, and the
relay publishes an event for an order that was never placed. The whole point of the outbox is
that the business change and its event share one transaction (`MANDATORY` makes that a rule).

Rejected by `OutboxAtomicityTest.aRolledBackOrderLeavesNothing`.
