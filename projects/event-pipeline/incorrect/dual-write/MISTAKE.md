# Publish to Kafka inside the transaction

`placeOrder` sends the event to Kafka itself, while its database transaction is still open, and
writes no outbox row. That is a dual write: two systems updated without a shared transaction.
If the transaction rolls back after the send (a constraint, a timeout, a crash before commit),
Kafka has an event for an order that does not exist. Sending after the commit has the opposite
problem: a crash in between loses the event. The outbox makes the event part of the database
transaction, and the relay sends it only after it was committed.

Rejected by `OutboxAtomicityTest.aRolledBackOrderLeavesNothing`, which rolls the transaction back
and finds a new record in the topic.

Because it writes no outbox row, it also fails the trace-context tests that place an order over
HTTP and relay it (`TraceContextTest`): there is no row to carry the context. That is the same
mistake, not a separate one.
