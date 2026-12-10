# Store the arrival time as the event time

The reading is stored with the time it arrived instead of the time it was measured. Every query
by time is then wrong for delayed and out-of-order readings: a reading measured at 00:00:02 that
arrived at 00:10:02 appears ten minutes later than it happened, and readings that arrived
together all get the same time, whatever order they were measured in. Arrival time is a property
of the pipeline, event time a property of the measurement; keep both and query by event time.

Rejected by `test_processor.test_stores_a_valid_event_with_its_event_time_and_ingestion_time` and
`test_processor.test_out_of_order_arrivals_are_stored_and_queried_in_event_time_order` (all five
readings are stored with the one time they arrived at).
