# Drop messages when the producer is full

When the producer's local queue is full, the message is skipped and publishing goes on. Under a
burst, or while the broker is slow, readings vanish without an error, and nothing downstream can
tell a lost reading from one that was never measured. Backpressure means the producer waits (here,
by serving delivery callbacks until there is room) and the slowdown travels back to the source,
which can then buffer, sample down or shed load deliberately.

Rejected by `test_pipeline.test_a_full_producer_queue_makes_ingest_wait_instead_of_dropping`.
