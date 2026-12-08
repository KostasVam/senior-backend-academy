package academy.pipeline.loyalty;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.status.PipelineMetrics;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The consumer side's business effect: one loyalty point per whole currency unit of a placed
 * order, taken back when it is cancelled.
 *
 * <p>Idempotent by event id: the id is recorded in processed_event in the same transaction as the
 * effect. A duplicate finds its id already there and changes nothing; if the transaction fails,
 * neither the effect nor the id is stored, and a redelivery applies it.
 */
@Service
public class LoyaltyProcessor {

    private final JdbcClient jdbc;
    private final PipelineMetrics metrics;

    public LoyaltyProcessor(JdbcClient jdbc, PipelineMetrics metrics) {
        this.jdbc = jdbc;
        this.metrics = metrics;
    }

    /**
     * Applies one message. Returns true if it changed something, false for a duplicate.
     *
     * @throws academy.pipeline.events.InvalidEventException if the message can never be processed
     */
    @Transactional
    public boolean apply(String payload) {
        OrderEvent event = OrderEvent.fromJson(payload);
        // MISTAKE: duplicates are recognised by the order id, so the second event of an order
        // (its cancellation) is taken for a duplicate of the first.
        int fresh = jdbc.sql("insert into processed_event (event_id) values (:id) on conflict (event_id) do nothing")
                .param("id", event.orderId())
                .update();
        if (fresh == 0) {
            metrics.duplicateSkipped();
            return false;
        }
        long points = event.amountCents() / 100;
        long delta = event.type() == OrderEvent.Type.OrderPlaced ? points : -points;
        jdbc.sql("""
                insert into loyalty_account (customer_id, points) values (:customer, :delta)
                on conflict (customer_id) do update set points = loyalty_account.points + excluded.points""")
                .param("customer", event.customerId())
                .param("delta", delta)
                .update();
        return true;
    }
}
