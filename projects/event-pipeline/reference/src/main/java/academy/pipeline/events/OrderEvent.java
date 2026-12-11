package academy.pipeline.events;

import java.util.Objects;
import java.util.UUID;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * An event about an order, as it travels through the outbox and Kafka. The JSON form is the
 * contract between the two services:
 *
 * <pre>
 * {"schemaVersion":1,"eventId":"…","type":"OrderPlaced","orderId":"…","customerId":"c-1","amountCents":1250}
 * </pre>
 *
 * <p>{@code customerEmail} is optional (added in template 1.1.0, so readers of version 1 that do
 * not know it ignore it). It is personal data: it travels in the event for the services that need
 * it, and must never be written to a log (see {@code LogRedaction}).
 *
 * <p>Readers ignore fields they do not know, so a producer can add fields without breaking
 * consumers that have not been updated. A missing or invalid required field is an
 * {@link InvalidEventException}: such a message can never be processed, however often it is
 * retried.
 */
public record OrderEvent(UUID eventId, Type type, UUID orderId, String customerId, long amountCents, String customerEmail) {

    public enum Type { OrderPlaced, OrderCancelled }

    public static final int SCHEMA_VERSION = 1;
    private static final JsonMapper JSON = JsonMapper.shared();

    public OrderEvent {
        Objects.requireNonNull(eventId);
        Objects.requireNonNull(type);
        Objects.requireNonNull(orderId);
        if (customerId == null || customerId.isBlank() || customerId.length() > 64) {
            throw new InvalidEventException("customerId must be 1 to 64 characters");
        }
        if (amountCents <= 0) {
            throw new InvalidEventException("amountCents must be positive: " + amountCents);
        }
        if (customerEmail != null
                && (customerEmail.length() < 3 || customerEmail.length() > 254 || customerEmail.indexOf('@') < 1 || customerEmail.chars().anyMatch(Character::isWhitespace))) {
            throw new InvalidEventException("customerEmail is not an e-mail address"); // never quote it
        }
    }

    /** An event without an e-mail address. */
    public OrderEvent(UUID eventId, Type type, UUID orderId, String customerId, long amountCents) {
        this(eventId, type, orderId, customerId, amountCents, null);
    }

    public static OrderEvent placed(UUID orderId, String customerId, long amountCents) {
        return placed(orderId, customerId, null, amountCents);
    }

    public static OrderEvent placed(UUID orderId, String customerId, String customerEmail, long amountCents) {
        return new OrderEvent(UUID.randomUUID(), Type.OrderPlaced, orderId, customerId, amountCents, customerEmail);
    }

    public static OrderEvent cancelled(UUID orderId, String customerId, long amountCents) {
        return new OrderEvent(UUID.randomUUID(), Type.OrderCancelled, orderId, customerId, amountCents);
    }

    /** The Kafka key: every event of one order goes to the same partition, in order. */
    public String key() {
        return orderId.toString();
    }

    public String toJson() {
        ObjectNode node = JSON.createObjectNode()
                .put("schemaVersion", SCHEMA_VERSION)
                .put("eventId", eventId.toString())
                .put("type", type.name())
                .put("orderId", orderId.toString())
                .put("customerId", customerId)
                .put("amountCents", amountCents);
        if (customerEmail != null) {
            node.put("customerEmail", customerEmail);
        }
        return JSON.writeValueAsString(node);
    }

    public static OrderEvent fromJson(String json) {
        if (json == null) {
            throw new InvalidEventException("no payload");
        }
        try {
            JsonNode node = JSON.readTree(json);
            if (node == null || !node.isObject()) {
                throw new InvalidEventException("not a JSON object");
            }
            int version = required(node, "schemaVersion").asInt();
            if (version != SCHEMA_VERSION) {
                throw new InvalidEventException("unsupported schemaVersion " + version);
            }
            JsonNode amount = required(node, "amountCents");
            if (!amount.isIntegralNumber()) {
                throw new InvalidEventException("amountCents must be a whole number");
            }
            JsonNode email = node.get("customerEmail");
            if (email != null && !email.isNull() && !email.isString()) {
                throw new InvalidEventException("customerEmail must be a string");
            }
            return new OrderEvent(
                    UUID.fromString(required(node, "eventId").asString()),
                    Type.valueOf(required(node, "type").asString()),
                    UUID.fromString(required(node, "orderId").asString()),
                    required(node, "customerId").asString(),
                    amount.asLong(),
                    email == null || email.isNull() ? null : email.asString());
        } catch (JacksonException | IllegalArgumentException | NullPointerException e) {
            if (e instanceof InvalidEventException invalid) {
                throw invalid;
            }
            throw new InvalidEventException("unreadable event: " + e.getMessage());
        }
    }

    private static JsonNode required(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || value.isNull()) {
            throw new InvalidEventException("missing field " + field);
        }
        return value;
    }
}
