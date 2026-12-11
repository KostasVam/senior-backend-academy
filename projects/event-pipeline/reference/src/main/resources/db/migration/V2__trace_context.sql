-- Trace-context propagation (stage "operate"): the context of the operation that wrote each
-- outbox row, so that the relay can copy it into the Kafka record's headers. Nullable: rows
-- written before this migration, or by an operation without a context, have none. traceparent
-- and tracestate are text, not varchar(n): a context value must never be able to fail the
-- business write it travels with. correlation_id is validated to at most 64 characters first.
alter table outbox add column correlation_id varchar(64);
alter table outbox add column traceparent    text;
alter table outbox add column tracestate     text;
