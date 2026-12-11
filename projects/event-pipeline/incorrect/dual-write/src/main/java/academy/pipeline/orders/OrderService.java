package academy.pipeline.orders;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.outbox.EventPublisher;
import academy.pipeline.outbox.Outbox;
import academy.pipeline.outbox.OutboxRow;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The producer side's business operations. Each one changes the order and appends its event to
 * the outbox in the same database transaction: both are committed, or neither is. Nothing here
 * talks to Kafka.
 */
@Service
public class OrderService {

    private final JdbcClient jdbc;
    private final Outbox outbox;
    private final EventPublisher kafka;

    public OrderService(JdbcClient jdbc, Outbox outbox, EventPublisher kafka) {
        this.jdbc = jdbc;
        this.outbox = outbox;
        this.kafka = kafka;
    }

    /** Places an order and records OrderPlaced. Returns the new order's id. */
    @Transactional
    public UUID placeOrder(String customerId, long amountCents) {
        return placeOrder(customerId, null, amountCents);
    }

    /**
     * Places an order with an optional e-mail address for the customer, which travels in the
     * OrderPlaced event only (it is not stored with the order). Returns the new order's id.
     */
    @Transactional
    public UUID placeOrder(String customerId, String customerEmail, long amountCents) {
        UUID id = UUID.randomUUID();
        OrderEvent event = OrderEvent.placed(id, customerId, customerEmail, amountCents); // validates the input
        jdbc.sql("insert into customer_order (id, customer_id, amount_cents, status) values (:id, :customer, :amount, 'PLACED')")
                .param("id", id)
                .param("customer", customerId)
                .param("amount", amountCents)
                .update();
        // MISTAKE: the event is sent to Kafka directly, inside the database transaction. If the
        // transaction then rolls back, the event has already left: a dual write.
        kafka.publish(new OutboxRow(0, event.eventId(), event.key(), event.toJson(), 0, null, null, null));
        return id;
    }

    /**
     * Cancels a placed order and records OrderCancelled.
     *
     * @throws IllegalArgumentException if there is no such order
     * @throws IllegalStateException if it is already cancelled
     */
    @Transactional
    public void cancelOrder(UUID orderId) {
        record Order(String customerId, long amountCents, String status) {}
        Order order = jdbc.sql("select customer_id, amount_cents, status from customer_order where id = :id for update")
                .param("id", orderId)
                .query((rs, n) -> new Order(rs.getString(1), rs.getLong(2), rs.getString(3)))
                .optional()
                .orElseThrow(() -> new IllegalArgumentException("no order " + orderId));
        if (!order.status().equals("PLACED")) {
            throw new IllegalStateException("order " + orderId + " is already cancelled");
        }
        jdbc.sql("update customer_order set status = 'CANCELLED' where id = :id").param("id", orderId).update();
        outbox.append(OrderEvent.cancelled(orderId, order.customerId(), order.amountCents()));
    }
}
