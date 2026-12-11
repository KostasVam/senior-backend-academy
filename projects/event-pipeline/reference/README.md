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
- **Logs and trace context.** Log lines are JSON, one object per line (Spring Boot's structured
  logging, Logstash layout). `CorrelationFilter` opens a `LogContext` for each HTTP request from
  its `X-Correlation-Id` (kept when it is 1 to 64 safe characters, else replaced; a received id is
  a hint for joining lines, not an identity, since a caller can send any id), `traceparent` and
  `tracestate` (every field, combined with `,`). A valid traceparent continues its trace: this hop gets a new parent-id (`spanId`,
  what a tracer would record as a span id) and keeps the sender's as `parentSpanId`; a missing or
  invalid one starts a new trace and drops the tracestate. The ids live in the MDC, so every line
  carries `correlationId`, `traceId` and `spanId`. `Outbox.append` stores the correlation id,
  the current traceparent and the received tracestate in the row (V2 migration); the publisher
  copies them, unchanged, into the record headers `correlation-id`, `traceparent` and
  `tracestate`; `LoyaltyListener` opens a context from those headers. Both the filter and the
  listener close it in try-with-resources, which restores the MDC as it was before (empty, on a
  pool thread). `TraceParent` parses and creates the W3C header by hand. This is trace-context
  propagation, not tracing: nothing is recorded, timed, exported or sampled.
- **Redaction by allow-list.** `customerEmail` travels in OrderPlaced but never reaches a log. The
  listener logs the payload through `LogRedaction`, which keeps only the fields known to be safe
  (`schemaVersion`, `eventId`, `type`, `orderId`, `amountCents`) and masks every other value,
  `customerId` included (leaving those fields out would be just as safe). A deny-list ("mask customerEmail") fails open: a field added later, a
  renamed or nested one, or personal data in free text would be logged. The allow-list fails
  closed. The Kafka producer listener is configured not to log record contents when a send fails
  (Spring Kafka's default logs the first 100 characters of the value).
- **Levels.** INFO for each record handled, a skipped duplicate included, because at-least-once
  delivery makes duplicates normal; WARN for a failed publication that will be retried; ERROR
  for a parked event and a dead-lettered record, which need someone to act. The relay's WARN and
  ERROR lines carry the row's correlation id.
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
- The relay forwards the producer's trace context; it does not act as a hop of its own. The
  dead-letter log line in `KafkaConfig` is written after the listener's context was closed, so
  it has no correlation id.
- The tracestate is forwarded as received (shortened only above 512 characters); its entries are
  not validated one by one, and this code adds none.
- Redaction is checked at the default log levels on the paths the tests drive. Personal data can
  still reach a log through an exception message that quotes its input (a JSON parse error in
  `OrderEvent.fromJson` or in Spring MVC's request handling) and through DEBUG or TRACE logging
  of `org.springframework.kafka` or `org.apache.kafka`, which can print whole records.
- Schema evolution is limited to adding fields (readers ignore unknown ones) and a version number
  that the consumer checks.
