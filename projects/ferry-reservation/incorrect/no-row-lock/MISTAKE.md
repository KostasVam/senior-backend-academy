# Decide on a reservation without locking it

Confirmation and cancellation read the reservation's status with a plain `select` and act on it.
Two confirmations of the same hold both read HELD, both move capacity from held to confirmed and
both write a booking reference; two cancellations of the same booking both read CONFIRMED and both
return its seat. Each request was correct alone; together they break the counters. Lock the row
(`select … for update`) or make the change conditional on the status you read
(`update … where status = 'HELD'`, then check the row count).

Rejected by `ConcurrencyTest.duplicateConfirmationsAtOnceBookOnce` and
`ConcurrencyTest.concurrentCancellationsReturnTheCapacityOnce`.
