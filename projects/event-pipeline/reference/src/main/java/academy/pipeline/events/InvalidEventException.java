package academy.pipeline.events;

/** A message that can never be processed: retrying it cannot help. */
public class InvalidEventException extends IllegalArgumentException {

    public InvalidEventException(String message) {
        super(message);
    }
}
