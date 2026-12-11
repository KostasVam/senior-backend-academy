package academy.pipeline.outbox;

import java.util.UUID;

/**
 * A row of the outbox as the relay reads it. {@code correlationId}, {@code traceparent} and
 * {@code tracestate} are the context of the operation that wrote the row, or null if it had none.
 */
public record OutboxRow(long id, UUID eventId, String key, String payload, int attempts,
        String correlationId, String traceparent, String tracestate) {}
