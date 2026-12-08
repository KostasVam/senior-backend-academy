package academy.pipeline.outbox;

/**
 * Sends one outbox event to the broker and returns only when the broker has acknowledged it.
 * When it could not, it throws, and the event must be treated as not sent: a
 * {@link PublishException} that is {@code retriable} when the broker was unavailable or slow, or
 * any other RuntimeException for a failure that trying again will not fix.
 */
public interface EventPublisher {

    void publish(OutboxRow row);
}
