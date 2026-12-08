# Skip a failed event and continue

When a row cannot be published, the relay records the failure and goes on with the next rows in
the same round. That keeps the pipeline moving, but an order's cancellation can now be published
before its placement, and every consumer sees them in the wrong order. A round has to stop at the
first failure; only an event that has been parked on purpose may be passed.

Rejected by `RelayTest.stopsAtAFailureSoLaterEventsCannotOvertakeIt`.
