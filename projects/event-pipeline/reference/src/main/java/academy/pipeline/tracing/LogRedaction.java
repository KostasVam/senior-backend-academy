package academy.pipeline.tracing;

import java.util.List;
import java.util.Set;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Makes an event payload safe to log. Personal data in an event is needed by the services that
 * process it, not by everyone who can read the logs, and logs are kept longer, copied further
 * and protected less than the databases.
 *
 * <p>An allow-list, not a deny-list. Listing the sensitive fields ("mask customerEmail") fails
 * open: a field added later, a renamed one ({@code email}), a nested one
 * ({@code {"customer":{"email":…}}}) or personal data in free text would all be logged. Listing
 * the fields known to be safe fails closed: anything else is masked until someone decides it may
 * be logged. {@code customerId} is not on the list either: it is pseudonymous personal data, and
 * the order id is enough to find the customer.
 */
public final class LogRedaction {

    /** Top-level payload fields whose value may go into a log line as it is. */
    public static final Set<String> LOGGABLE_FIELDS = Set.of("schemaVersion", "eventId", "type", "orderId", "amountCents");
    public static final String MASK = "[redacted]";

    private static final JsonMapper JSON = JsonMapper.shared();

    private LogRedaction() {}

    /**
     * The payload with the value of every field not in {@link #LOGGABLE_FIELDS} replaced by
     * {@link #MASK}; the field names stay, so a reader sees what was there (leaving such fields
     * out altogether is just as safe). A payload that is not
     * a JSON object is not logged at all, only its length: it cannot be checked.
     */
    public static String redactPayload(String payload) {
        if (payload == null) {
            return "[no payload]";
        }
        JsonNode node;
        try {
            node = JSON.readTree(payload);
        } catch (JacksonException e) {
            node = null;
        }
        if (!(node instanceof ObjectNode object)) {
            return "[unreadable payload, " + payload.length() + " characters]";
        }
        List<String> masked = object.propertyNames().stream().filter(name -> !LOGGABLE_FIELDS.contains(name)).toList();
        for (String name : masked) {
            object.put(name, MASK);
        }
        return JSON.writeValueAsString(object);
    }
}
