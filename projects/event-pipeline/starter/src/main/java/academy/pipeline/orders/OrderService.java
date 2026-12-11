package academy.pipeline.orders;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.outbox.Outbox;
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

    public OrderService(JdbcClient jdbc, Outbox outbox) {
        this.jdbc = jdbc;
        this.outbox = outbox;
    }

    /**
     * Places an order and records OrderPlaced. Returns the new order's id.
     *
     * @throws IllegalArgumentException if the customer id or the amount is invalid
     */
    @Transactional
    public UUID placeOrder(String customerId, long amountCents) {
        return placeOrder(customerId, null, amountCents);
    }

    /**
     * Places an order with an optional e-mail address for the customer, which travels in the
     * OrderPlaced event only (it need not be stored with the order). Returns the new order's id.
     *
     * @throws IllegalArgumentException if the customer id, the e-mail address or the amount is invalid
     */
    @Transactional
    public UUID placeOrder(String customerId, String customerEmail, long amountCents) {
        // Stage "outbox": insert the order (status PLACED) and append OrderEvent.placed(...) to the
        // outbox, so that both are committed together or not at all.
        throw new UnsupportedOperationException("TODO: placeOrder");
    }

    /**
     * Cancels a placed order and records OrderCancelled (same customer and amount).
     *
     * @throws IllegalArgumentException if there is no such order
     * @throws IllegalStateException if it is already cancelled
     */
    @Transactional
    public void cancelOrder(UUID orderId) {
        throw new UnsupportedOperationException("TODO: cancelOrder");
    }
}
