package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import academy.pipeline.events.OrderEvent;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Acceptance criterion ac-atomic: an order and its event are committed together, or not at all. */
class OutboxAtomicityTest extends PipelineTestSupport {

    @Test
    void aCommittedOrderHasItsOutboxRecord() {
        String customer = newCustomer();
        UUID order = orders.placeOrder(customer, 12_50);

        assertEquals("PLACED", jdbc.sql("select status from customer_order where id = :id").param("id", order).query(String.class).single());
        List<UUID> events = eventIds(order);
        assertEquals(1, events.size(), "one event for one operation");
        assertEquals("PENDING", outboxStatus(events.get(0)));
        assertEquals(0, attempts(events.get(0)));

        String payload = jdbc.sql("select payload from outbox where event_id = :id").param("id", events.get(0)).query(String.class).single();
        OrderEvent event = OrderEvent.fromJson(payload);
        assertEquals(new OrderEvent(events.get(0), OrderEvent.Type.OrderPlaced, order, customer, 12_50), event);
    }

    /**
     * Stands for the process failing before the commit: the transaction is rolled back. Nothing
     * may remain, in the database or in Kafka.
     */
    @Test
    void aRolledBackOrderLeavesNothing() {
        String customer = newCustomer();
        long kafkaBefore = recordsIn(TOPIC);

        tx.executeWithoutResult(status -> {
            orders.placeOrder(customer, 99_00);
            status.setRollbackOnly();
        });

        assertEquals(0L, jdbc.sql("select count(*) from customer_order where customer_id = :c").param("c", customer).query(Long.class).single());
        assertEquals(0L, jdbc.sql("select count(*) from outbox").query(Long.class).single(), "no outbox record survives a rollback");
        assertEquals(kafkaBefore, recordsIn(TOPIC), "nothing reached Kafka for an order that was never committed");
    }

    @Test
    void aCancellationAddsItsOwnEventAfterThePlacement() {
        String customer = newCustomer();
        UUID order = orders.placeOrder(customer, 30_00);
        orders.cancelOrder(order);

        assertEquals("CANCELLED", jdbc.sql("select status from customer_order where id = :id").param("id", order).query(String.class).single());
        List<String> payloads = jdbc.sql("select payload from outbox where aggregate_id = :key order by id").param("key", order.toString()).query(String.class).list();
        assertEquals(2, payloads.size());
        OrderEvent placed = OrderEvent.fromJson(payloads.get(0));
        OrderEvent cancelled = OrderEvent.fromJson(payloads.get(1));
        assertEquals(OrderEvent.Type.OrderPlaced, placed.type());
        assertEquals(OrderEvent.Type.OrderCancelled, cancelled.type());
        assertEquals(30_00, cancelled.amountCents());
        assertEquals(customer, cancelled.customerId());
        assertNotEquals(placed.eventId(), cancelled.eventId(), "every event has its own id");
    }

    @Test
    void aRejectedOperationRecordsNoEvent() {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        orders.cancelOrder(order);
        assertThrows(IllegalStateException.class, () -> orders.cancelOrder(order), "already cancelled");
        assertThrows(IllegalArgumentException.class, () -> orders.cancelOrder(UUID.randomUUID()), "no such order");
        assertThrows(IllegalArgumentException.class, () -> orders.placeOrder(newCustomer(), 0), "amount must be positive");
        assertEquals(2L, jdbc.sql("select count(*) from outbox").query(Long.class).single());
    }
}
