package academy.equipment.web;

import java.util.List;
import java.util.Map;

/** One or more invalid fields or parameters found by the web layer: answered with 400. */
public class InvalidRequestException extends RuntimeException {

    private final List<Map<String, String>> errors;

    public InvalidRequestException(String field, String message) {
        this(List.of(Map.of("field", field, "message", message)));
    }

    public InvalidRequestException(List<Map<String, String>> errors) {
        super("invalid fields: " + errors);
        this.errors = List.copyOf(errors);
    }

    /** Each entry has a {@code field} and a {@code message}. */
    public List<Map<String, String>> errors() {
        return errors;
    }
}
