package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.tracing.LogRedaction;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Acceptance criterion ac-redaction: what may be logged of a payload. No containers. */
class LogRedactionTest {

    static final JsonMapper JSON = JsonMapper.shared();

    @Test
    void keepsTheSafeFieldsAndMasksEverythingElse() {
        UUID order = UUID.randomUUID();
        OrderEvent event = OrderEvent.placed(order, "c-redaction", "someone@example.com", 12_34);
        String withExtras = event.toJson().replace("}", ",\"notes\":\"call someone@example.com\",\"customer\":{\"email\":\"someone@example.com\"}}");

        String redacted = LogRedaction.redactPayload(withExtras);
        assertFalse(redacted.contains("someone@example.com"), redacted);
        JsonNode node = JSON.readTree(redacted);
        assertEquals(event.eventId().toString(), node.get("eventId").asString());
        assertEquals(order.toString(), node.get("orderId").asString());
        assertEquals("OrderPlaced", node.get("type").asString());
        assertEquals(1234, node.get("amountCents").asLong());
        assertEquals(1, node.get("schemaVersion").asInt());
        for (String masked : new String[] {"customerEmail", "customerId", "notes", "customer"}) {
            JsonNode value = node.get(masked);
            assertTrue(value == null || LogRedaction.MASK.equals(value.asString()), masked + " is not on the allow-list: masked or left out");
        }
    }

    @Test
    void logsOnlyTheLengthOfAPayloadItCannotRead() {
        assertEquals("[unreadable payload, 8 characters]", LogRedaction.redactPayload("not json"));
        assertEquals("[unreadable payload, 5 characters]", LogRedaction.redactPayload("[1,2]"));
        assertEquals("[unreadable payload, 21 characters]", LogRedaction.redactPayload("\"someone@example.com\""));
        assertEquals("[no payload]", LogRedaction.redactPayload(null));
    }
}
