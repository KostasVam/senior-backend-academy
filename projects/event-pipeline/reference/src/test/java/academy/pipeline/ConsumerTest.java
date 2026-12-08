package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.events.InvalidEventException;
import academy.pipeline.events.OrderEvent;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Acceptance criterion ac-idempotent: the consumer's effect, called directly. */
class ConsumerTest extends PipelineTestSupport {

    @Test
    void appliesAPlacedOrder() {
        String customer = newCustomer();
        OrderEvent placed = OrderEvent.placed(UUID.randomUUID(), customer, 123_45);
        assertTrue(processor.apply(placed.toJson()));
        assertEquals(123, points(customer), "one point per whole currency unit");
        assertTrue(processed(placed.eventId()));
    }

    @Test
    void ignoresADuplicateEvent() {
        String customer = newCustomer();
        String payload = OrderEvent.placed(UUID.randomUUID(), customer, 50_00).toJson();
        assertTrue(processor.apply(payload));
        assertFalse(processor.apply(payload), "the same event id again");
        assertEquals(50, points(customer), "applied once");
    }

    @Test
    void appliesEveryEventOfTheSameOrder() {
        String customer = newCustomer();
        UUID order = UUID.randomUUID();
        assertTrue(processor.apply(OrderEvent.placed(order, customer, 40_00).toJson()));
        assertTrue(processor.apply(OrderEvent.cancelled(order, customer, 40_00).toJson()), "a different event of the same order is not a duplicate");
        assertEquals(0, points(customer));
    }

    @Test
    void rejectsAMessageThatCanNeverBeProcessedAndStoresNothing() {
        String customer = newCustomer();
        UUID id = UUID.randomUUID();
        for (String bad : new String[] {
            "{not json",
            "[]",
            "{\"schemaVersion\":1,\"eventId\":\"" + id + "\",\"type\":\"OrderShipped\",\"orderId\":\"" + id + "\",\"customerId\":\"" + customer + "\",\"amountCents\":100}",
            "{\"schemaVersion\":1,\"eventId\":\"" + id + "\",\"type\":\"OrderPlaced\",\"orderId\":\"" + id + "\",\"customerId\":\"" + customer + "\",\"amountCents\":-100}",
            "{\"schemaVersion\":2,\"eventId\":\"" + id + "\",\"type\":\"OrderPlaced\",\"orderId\":\"" + id + "\",\"customerId\":\"" + customer + "\",\"amountCents\":100}",
        }) {
            assertThrows(InvalidEventException.class, () -> processor.apply(bad), bad);
        }
        assertFalse(processed(id));
        assertEquals(0, points(customer));
    }
}
