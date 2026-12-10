# Ferry reservation: starter

Build the reservation core of a fictional ferry booking platform in Java 21 with Spring Boot and
PostgreSQL: search sailings, hold capacity for a while, confirm with a simulated payment, cancel,
and expire abandoned holds, without ever selling more than a sailing has, also when requests
race. The project page in Senior Backend Academy describes each stage, its acceptance criteria
and hints.

This is not an integration with any real ferry operator. The ports are real places; the vessels,
timetable, capacities and fares are invented. No real payment provider is called and no real
passenger data is handled: passengers are names only.

## Requirements

- JDK 21 (`java -version`) and Maven 3.9 or newer (`mvn -v`)
- Docker, or another container runtime that Testcontainers supports: the tests start their own
  PostgreSQL (`postgres:17.6`) container and remove it afterwards
- About 1 GB of disk for Maven downloads and the image

## Run the tests

```
mvn test
```

The first run downloads Spring Boot, its dependencies and the image. At first every test fails.
The tests are the specification; one run takes under a minute after the first.

| Stage | What to write | Tests |
| --- | --- | --- |
| model | `ReservationStatus.canMoveTo` | `StateMachineTest.allowsExactlyTheDocumentedTransitions` |
| reserve | `Inventory`, `ReservationService.hold`, `confirm`, `cancel` | `ReservationFlowTest`; `StateMachineTest` and `ApiTest` except the three tests that also call the sweeper |
| expire | `ExpirySweeper.sweep` | `ExpiryTest`, and the rest of `StateMachineTest` and `ApiTest` |
| concurrency | make every operation safe when requests race | `ConcurrencyTest` |
| recovery | crashes before the commit, and retries | `RecoveryTest` |

Run one class with `mvn test -Dtest=ConcurrencyTest`.

To run it by hand: `docker compose up -d` starts PostgreSQL on 127.0.0.1:5432 (or set
`POSTGRES_PORT=5433` if that port is taken, and start the application with
`SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5433/ferry`), and `mvn spring-boot:run` starts
the application on port 8080 with a demo catalogue of sailings for the next 14 days and the
sweeper running every 10 s. `docker compose down` stops and removes this project's container and
its data.

```
GET  /sailings?from=PIR&to=HER&date=2027-03-01
POST /reservations               {"sailingId": "…", "category": "SEAT", "passengers": ["Test Passenger 1"]}
GET  /reservations/{id}
POST /reservations/{id}/confirm  {"paymentMethod": "pm-card-ok"}      ("pm-card-declined" is declined)
POST /reservations/{id}/cancel
```

## Domain and simplifying assumptions

- **Catalogue.** Ports, vessels, routes (one origin, one destination) and sailings (a route, a
  vessel, a departure and an arrival). No multi-leg journeys.
- **Capacity categories.** Each sailing sells `SEAT` (a lounge seat) and `CABIN` (a berth) with
  their own capacity and fare. Capacity is a count per category, not an assigned seat. Vehicles
  are not modelled.
- **Reservations.** One reservation is one category on one sailing for 1 to 9 passengers, one unit
  each. It starts `HELD` for `ferry.hold-for` (15 minutes), is `CONFIRMED` by a successful
  payment, and may be `CANCELLED`; a hold not confirmed in time becomes `EXPIRED`.
- **Closing.** New holds, confirmations and cancellations of bookings are refused from
  `ferry.closes-before-departure` (30 minutes) before departure. A live hold may still be
  cancelled: that only returns its capacity sooner.
- **Capacity policy.** A hold counts against capacity until it is confirmed, cancelled or expired.
  Cancelling a hold or a booking, and expiring a hold, return its capacity. An expired hold whose
  sweep has not run yet still counts until the sweep: at most one sweep interval later.
- **Payments.** `SimulatedPaymentGateway` is deterministic and keeps its charges in memory, like a
  provider on the other side of the network: a rollback in your database does not undo a charge.
  There are no refunds: a cancelled booking's charge stays as it is.
- **Time.** Every time comes from the injected `Clock`; the tests set it.

## Contract

What is complete: the schema (`V1__create_ferry.sql`) and demo catalogue (`V2__demo_catalogue.sql`),
the catalogue search, the payment gateway, the HTTP interface, the scheduler and the
configuration. What you write is marked `TODO`.

- **State machine.** `ReservationStatus.canMoveTo` allows exactly HELD → CONFIRMED, CANCELLED or
  EXPIRED, and CONFIRMED → CANCELLED.
- **Inventory.** `held + confirmed <= capacity` for every sailing and category, whatever runs at
  the same time, and the counters always equal the quantities of the `HELD` and `CONFIRMED`
  reservations. `hold` refuses with `SOLD_OUT` when not enough is free, `NOT_FOUND` when the sailing
  does not sell the category. The counters change in the caller's transaction.
- **Hold.** Validates the request (`INVALID_REQUEST`), checks the sailing (`NOT_FOUND`,
  `SAILING_CLOSED`), holds one unit per passenger and records the reservation as `HELD` with
  `expires_at = now + hold-for` and `amount_cents = fare × passengers`.
- **Confirm.** A `HELD` reservation whose `expires_at` is still in the future: charge its amount and
  confirm it with a booking reference. Already `CONFIRMED`: return it unchanged, charge nothing.
  Time up (swept or not): `EXPIRED`. `CANCELLED`: `INVALID_TRANSITION`. Declined: `PAYMENT_DECLINED`,
  and the hold stays. Two confirmations at once book once; a confirmation retried after a crash
  must not charge again.
- **Cancel.** A `HELD` reservation whose `expires_at` is still in the future, or a `CONFIRMED` one
  before the sailing closes (else `SAILING_CLOSED`): cancel and return the capacity. Already
  `CANCELLED`: return it unchanged. `EXPIRED`, or a hold whose time is up (swept or not):
  `INVALID_TRANSITION`.
- **Sweep.** Expires `HELD` reservations with `expires_at <= now`, at most `batch-size` per call
  (not tested), returns their capacity, and returns how many it expired. Two sweepers may run at
  once. A hold that is being confirmed at that
  moment must end up either confirmed or expired, never both. A new `ExpirySweeper` (after a
  restart) must find holds that expired while the application was down.

## Your notes

Record your domain model, API contract, state machine, ADRs, test runs and failure experiments in
the Academy's project page. Nothing there or here is verified by the Academy: your test results
are your own report.
