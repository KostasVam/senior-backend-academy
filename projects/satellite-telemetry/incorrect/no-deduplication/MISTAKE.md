# Insert without handling duplicates

Every message is inserted as it comes. The primary key on `event_id` still prevents a second row,
but the duplicate now fails with a unique violation instead of being skipped: the consumer stops,
the record is not committed, and every restart fails on it again. Duplicates are normal in an
at-least-once pipeline (a retransmitting device, a redelivery after a crash), so recognising them
is part of the processing, not an error.

Rejected by `test_processor.test_a_duplicate_event_is_skipped_and_counted` and
`test_pipeline.test_the_pipeline_stores_each_event_once_despite_faults`.
