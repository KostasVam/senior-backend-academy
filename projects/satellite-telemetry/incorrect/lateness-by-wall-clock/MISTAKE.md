# Judge lateness by the processing time

Lateness is measured against the moment the consumer happens to process the reading. Then the same
reading is on time when processed at once and late when the consumer was behind, or when it is
reprocessed tomorrow after a restore: the result depends on the pipeline's backlog, not on the
reading. Measure lateness against the ingestion time carried with the record, which is the same
on every delivery.

Rejected by `test_processor.test_lateness_depends_on_the_ingestion_time_not_on_when_it_is_processed`:
a reading measured an hour ago and ingested a second later is judged late because it is processed
now, and raises no alert.
