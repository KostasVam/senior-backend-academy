# Event pipeline: starter

Build a reliable event pipeline in Java 21 with Spring Boot, PostgreSQL and Kafka: an order
service that records each change and its event in one transaction (a transactional outbox), a
relay that publishes the outbox to Kafka, and a loyalty service that consumes the events exactly
once in effect, although Kafka may deliver them more than once. The project page in Senior
Backend Academy describes each stage, its acceptance criteria and hints.

## Requirements

- JDK 21 (`java -version`) and Maven 3.9 or newer (`mvn -v`)
- Docker, or another container runtime that Testcontainers supports: the tests start their own
  PostgreSQL (`postgres:17.6`) and Kafka (`apache/kafka:4.4.0`) containers and remove them
  afterwards
- About 1.5 GB of disk for Maven downloads and the two images, and 2 GB of free memory

## Run the tests

```
mvn test
```

The first run downloads Spring Boot, its dependencies and both images. At first every test fails.
The tests are the specification; one run takes one to three minutes.

| Stage | What to write | Tests |
| --- | --- | --- |
| outbox | `OrderService.placeOrder`, `cancelOrder`, `Outbox.append` | `OutboxAtomicityTest` |
| relay | `OutboxRelay.relayOnce`: publish, mark, retry, park | `RelayTest` (all but the two-relay test) |
| consumer | `LoyaltyProcessor.apply`, idempotent | `ConsumerTest`, `StatusTest` (which also needs the relay) |
| failures | order under failure and with two relays; crashes and redelivery | `RelayTest.twoRelaysNeverPublishOutOfOrder`, `EndToEndTest` (all but the poison test) |
| poison | the error handler in `KafkaConfig` | `EndToEndTest.movesAPoisonMessageAsideAndKeepsGoing` |
| operate | `TraceParent`, `LogContext.open`, `LogRedaction`, `LoggingConfig`, `CorrelationFilter`, the headers in `KafkaEventPublisher`, the context and log line in `LoyaltyListener`, the three outbox columns | `TraceParentTest`, `LogContextTest`, `LogRedactionTest`, `TraceContextTest` |

Run one class with `mvn test -Dtest=RelayTest`.

To run it by hand: `docker compose up -d` starts PostgreSQL on 127.0.0.1:5432 and Kafka on
127.0.0.1:9092, and `mvn spring-boot:run` starts the application on port 8080 with the relay
running every 500 ms and the consumer listening. `POST /orders` with
`{"customerId":"c-1","amountCents":1250}` (optionally with `"customerEmail":"c-1@example.com"`,
and the headers `X-Correlation-Id` and `traceparent`), `POST /orders/{id}/cancel`, and `GET /pipeline/status`.
`docker compose down` stops and removes this project's containers and their data.

## Contract

What is complete: the schema (`V1__create_pipeline.sql`, `V2__trace_context.sql`), the JSON log
format (`application.properties`), the event and its JSON form (`OrderEvent`), the status, the
HTTP interface and the configuration. The Kafka publisher and the listener work for the first
five stages; in stage operate you add the trace context to them. What you write is marked `TODO`.

- **Producer.** `placeOrder` and `cancelOrder` change `customer_order` and append the event to
  `outbox` in the same transaction. A rolled-back operation leaves no row and sends nothing.
  Invalid input is an `IllegalArgumentException`; cancelling a cancelled order an
  `IllegalStateException`. The outbox row's `aggregate_id` is the order id, which is also the
  Kafka key.
- **Relay.** `relayOnce()` publishes `PENDING` rows in `id` order through the `EventPublisher`
  and returns how many it published. A row becomes `PUBLISHED` (with `published_at`) only after
  `publish` returned. If `publish` throws an exception, the row stays `PENDING` with `attempts`
  increased and `last_error` set. A `PublishException` with `retriable()` true (the broker was
  unavailable or too slow) never parks the row: it waits until the broker is back. Any other
  failure parks it as `FAILED` when `attempts` reaches `maxAttempts`, and a `FAILED` row is not
  tried again. A round ends at a failed row, also one it has just parked: the rows behind it go in
  the next round. If `publish` throws an `Error` (the tests use one to stand for
  the process dying), the row must still be `PENDING` afterwards. No event of an order may be
  published before an earlier event of the same order, also when a publication fails and when
  two relays run at once.
- **Consumer.** `apply(payload)` parses the event with `OrderEvent.fromJson`, adds
  `amountCents / 100` points to the customer for `OrderPlaced` and takes them back for
  `OrderCancelled`, in `loyalty_account`. It returns `false`, changes nothing and calls
  `metrics.duplicateSkipped()` for an event it has already applied, and records applied event ids
  in `processed_event`. A message that can never be processed throws `InvalidEventException`.
- **Trace context and logs** (stage operate). `TraceParent.parse` accepts a W3C `traceparent`
  (https://www.w3.org/TR/trace-context/) and returns empty for a missing or invalid one, never
  throwing; `child()` keeps the trace id, makes a new random parent-id and keeps only the sampled
  flag; `newTrace()` makes random ids. `LogContext.open` puts `correlationId`, `traceId`,
  `spanId`, `traceFlags` and, when it continues a trace, `parentSpanId` into the MDC, keeps the
  received `tracestate` (every field combined with `,`, and only with a valid traceparent;
  `tracestateToForward`, which shortens it, is provided), replaces a missing or unsafe correlation
  id (anything but 1 to 64 of `A-Z a-z 0-9 . _ : -`), and its scope restores both as they were.
  `CorrelationFilter` and `LoyaltyListener` must leave nothing on their thread. `Outbox.append`
  stores `correlation_id`, `traceparent` and `tracestate`; the relay passes them on in the
  `OutboxRow` and logs its failures with the correlation id; `KafkaEventPublisher` sends them as
  the headers `correlation-id`, `traceparent` and `tracestate`; `LoyaltyListener` opens a context
  from those headers and logs `event applied` (or `duplicate event skipped`) with the record's
  `key` and the payload through `LogRedaction.redactPayload`, which keeps `schemaVersion`,
  `eventId`, `type`, `orderId` and `amountCents` and masks every other value with `[redacted]`
  (a payload that is not a JSON object becomes `[unreadable payload, N characters]`, null
  `[no payload]`). `LoggingConfig` must stop the Kafka producer listener from logging record
  contents. The customer's e-mail address must never appear in the log output.
- **Errors in the listener.** A record that can never be processed goes to the dead-letter topic
  (`orders.dlt`) and is counted with `metrics.deadLettered()`; the records behind it are still
  processed.

## Your notes

Record your design decisions, test runs and failure experiments in the Academy's project page.
Nothing there or here is verified by the Academy: your test results are your own report.
