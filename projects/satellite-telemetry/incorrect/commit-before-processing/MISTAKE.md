# Commit the offset before processing

The consumer commits each record's offset as soon as it receives it, and processes it afterwards.
If processing then fails for good (the database stays down, the process dies), the group has
already moved past the record: a restarted consumer begins after it, and the reading is lost
without any error. That is at-most-once delivery. Commit after the database transaction
committed; a crash in between then redelivers the record, and deduplication absorbs it.

Rejected by `test_pipeline.test_a_database_that_stays_down_stops_the_consumer_without_committing`.
