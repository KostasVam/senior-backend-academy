package academy.pipeline.outbox;

/**
 * A publication that failed. {@code retriable} says whether trying again later can succeed: true
 * when the broker was unavailable or too slow (it will come back), false when this event can
 * never be accepted as it is (too large, not authorised, rejected by the broker).
 */
public class PublishException extends RuntimeException {

    private final boolean retriable;

    public PublishException(String message, Throwable cause, boolean retriable) {
        super(message, cause);
        this.retriable = retriable;
    }

    public boolean retriable() {
        return retriable;
    }
}
