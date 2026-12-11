# The relay drops the trace context

The outbox row stores the producer's correlation id, traceparent and tracestate, but the publisher sends only
the key and the payload. Kafka carries nothing else across, so the consumer finds no headers: it
assigns a new correlation id and starts a new trace, and its log lines can no longer be joined to
the request that caused them. Nothing fails and every event is still applied; the break is only
visible when someone tries to follow one order through the logs. Context that is not written into
the message does not cross an asynchronous boundary: thread-local state such as the MDC stays
behind on the producer's thread, and the outbox column stays behind in the database.

Rejected by `TraceContextTest.theConsumerLogsTheProducersCorrelationId` (the record has no
`correlation-id` header) and `TraceContextTest.theTraceparentSurvivesTheRelayWithANewParentId`
(the record has no `traceparent` or `tracestate` header).
