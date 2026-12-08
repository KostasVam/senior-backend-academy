# Event pipeline: reference

One way to meet the starter's contract. Read it after your own attempt, or when stuck; there are
other correct designs.

## Design

- **Outbox in the business transaction.** `OrderService` writes the order and appends the event
  with `Outbox.append`, which is `@Transactional(propagation = MANDATORY)`: it joins the caller's
  transaction and refuses to run without one. Nothing on the producer side talks to Kafka.
- **One relay at a time.** `OutboxRelay.relayOnce` takes a transaction-scoped PostgreSQL advisory
  lock; a second relay gets nothing to do. Rows are read in `id` order, published one by one, and
  marked in the same transaction after each acknowledgement. A failure stops the round, so
  nothing overtakes the failed event. An unavailable broker (Kafka's retriable errors, which the
  publisher reports as a retriable `PublishException`) only delays the rows; any other failure
  parks the row as `FAILED` after `maxAttempts`, and the rest move on. The relay holds its transaction (and a connection) while it waits for Kafka,
  which is why the producer's timeouts are short.
- **At-least-once, not exactly-once.** A crash after the broker's acknowledgement and before the
  commit publishes the event again. Kafka's idempotent producer removes duplicates caused by the
  producer's own retries within one session, not these. Kafka transactions make
  read-process-write within Kafka atomic; they do not cover the outbox table or the consumer's
  PostgreSQL. End to end, the guarantee is: every committed event is delivered at least once, and
  its effect is applied once, because the consumer is idempotent.
- **Idempotent consumer.** `LoyaltyProcessor.apply` inserts the event id into `processed_event`
  (`on conflict do nothing`) and applies the points in the same transaction. The listener commits
  the offset after the method returns (`ack-mode=record`), so a crash in between redelivers the
  record, and the id is already there.
- **Poison messages.** `InvalidEventException` is not retried: the record goes to `orders.dlt`
  with the exception in its headers. Other failures are retried twice, half a second apart, then
  dead-lettered too.
- **Order.** The relay publishes in outbox `id` order. Ids are not commit order across
  transactions, but one order's operations are serialised: `cancelOrder` locks the order row, and
  can only run after the placement committed. Events are keyed by order id, so one order's events
  share a partition and arrive in order. Nothing promises an order between different orders.
- **Status.** `GET /pipeline/status`: pending, failed and published outbox rows, the age of the
  oldest pending row, processed events, skipped duplicates and dead-lettered records.

## Not guaranteed

- Order is lost for an order whose event was parked: its later events go on without it.
- A parked event, and a dead-lettered record, need an operator: nothing replays them.
- The consumer retries a transient failure only twice, half a second apart: a database outage
  longer than about a second dead-letters valid events.
- The backlog age is measured from `created_at`, the start of the producing transaction, not
  its commit.
- `processed_event` grows forever; a real service would delete old ids after a window longer than
  any possible redelivery.
- The two services share one PostgreSQL server here; each uses only its own tables.
- Schema evolution is limited to adding fields (readers ignore unknown ones) and a version number
  that the consumer checks.
