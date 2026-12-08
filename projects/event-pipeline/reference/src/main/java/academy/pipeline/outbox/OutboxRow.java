package academy.pipeline.outbox;

import java.util.UUID;

/** A row of the outbox as the relay reads it. */
public record OutboxRow(long id, UUID eventId, String key, String payload, int attempts) {}
