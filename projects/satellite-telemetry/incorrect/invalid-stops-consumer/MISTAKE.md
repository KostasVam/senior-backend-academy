# Let an invalid message stop processing

An invalid message raises out of the processor. The consumer stops on it, and because its offset
is never committed, every restart stops on the same message again: one malformed record halts its
whole partition (a poison message). Invalid messages need a documented policy that keeps the
partition moving; here they are recorded in `rejected_event` with a reason and counted.

Rejected by `test_processor.test_an_invalid_message_is_recorded_with_its_reason_and_nothing_else` and
`test_pipeline.test_an_invalid_record_is_set_aside_and_the_partition_keeps_going`.
