# Drop readings older than the newest one

A reading whose sequence number is lower than the newest stored for its sensor is dropped as
stale. Out-of-order delivery is normal (retransmissions, several network paths, a ground station
that forwards its buffer later), so this throws away valid measurements, and a gap that a delayed
reading would have filled stays open forever. The dropped reading is also counted as a duplicate,
which hides the loss in the metrics. Store late readings; decide separately what they
may still trigger.

Rejected by `test_processor.test_out_of_order_arrivals_are_stored_and_queried_in_event_time_order` and
`test_processor.test_missing_sequence_numbers_are_reported_until_they_arrive`.
