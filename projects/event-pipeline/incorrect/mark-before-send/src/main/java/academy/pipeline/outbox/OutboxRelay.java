package academy.pipeline.outbox;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Polls the outbox and publishes PENDING rows in id order.
 *
 * <p>Delivery is at least once. A row is marked PUBLISHED only after the broker acknowledged it,
 * in the same transaction that read it; if the process dies in between, the transaction rolls
 * back and the row is published again by the next round. Consumers must therefore tolerate
 * duplicates.
 *
 * <p>Order: one relay works at a time (a PostgreSQL advisory lock), and a round stops at the
 * first row it cannot publish, so no event overtakes an earlier one.
 *
 * <p>Failures: while the broker is unavailable or slow (a retriable {@link PublishException}),
 * rows wait as long as it takes, because the broker will come back. A failure that retrying
 * cannot fix counts towards {@code maxAttempts}; then the row is parked as FAILED and the rows
 * behind it move on. Parking trades order for progress, and a parked row needs an operator.
 */
@Component
public class OutboxRelay {

    private static final Logger LOG = LoggerFactory.getLogger(OutboxRelay.class);
    /** Any fixed number shared by every relay of this outbox. */
    private static final long RELAY_LOCK = 7_310_001L;

    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final PlatformTransactionManager transactions;
    private final EventPublisher publisher;
    private final RelaySettings settings;

    public OutboxRelay(JdbcClient jdbc, PlatformTransactionManager transactions, EventPublisher publisher, RelaySettings settings) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(transactions);
        this.transactions = transactions;
        this.publisher = publisher;
        this.settings = settings;
    }

    /**
     * One round: publishes up to {@code batchSize} pending rows. Returns how many were published;
     * 0 when there was nothing to do, the first row failed, or another relay is working.
     * An Error (such as the process being killed) is not caught: the round's transaction rolls
     * back and its rows stay PENDING.
     */
    public int relayOnce() {
        Integer published = tx.execute(status -> {
            Boolean locked = jdbc.sql("select pg_try_advisory_xact_lock(:lock)").param("lock", RELAY_LOCK).query(Boolean.class).single();
            if (!locked) {
                return 0; // another relay is running; it keeps the order
            }
            List<OutboxRow> batch = jdbc.sql("select id, event_id, aggregate_id as \"key\", payload, attempts, correlation_id, traceparent, tracestate from outbox where status = 'PENDING' order by id limit :n")
                    .param("n", settings.batchSize())
                    .query(OutboxRow.class)
                    .list();
            int done = 0;
            for (OutboxRow row : batch) {
                // MISTAKE: the row is marked as published, and that is committed, before it is
                // sent. If the send fails or the process dies, the event is lost.
                TransactionTemplate own = new TransactionTemplate(transactions);
                own.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
                own.executeWithoutResult(s ->
                        jdbc.sql("update outbox set status = 'PUBLISHED', published_at = now() where id = :id").param("id", row.id()).update());
                try {
                    publisher.publish(row);
                } catch (RuntimeException e) {
                    recordFailure(row, e);
                    break;
                }
                done++;
            }
            return done;
        });
        return published == null ? 0 : published;
    }

    private void recordFailure(OutboxRow row, RuntimeException e) {
        int attempts = row.attempts() + 1;
        boolean transientFailure = e instanceof PublishException p && p.retriable();
        boolean park = !transientFailure && attempts >= settings.maxAttempts();
        String message = String.valueOf(e.getMessage());
        jdbc.sql("update outbox set attempts = :attempts, status = :status, last_error = :error where id = :id")
                .param("attempts", attempts)
                .param("status", park ? "FAILED" : "PENDING")
                .param("error", message.length() > 500 ? message.substring(0, 500) : message)
                .param("id", row.id())
                .update();
        if (park) {
            LOG.atError().addKeyValue("correlationId", row.correlationId())
                    .log("Outbox event {} parked as FAILED after {} attempts: {}", row.eventId(), attempts, message);
        } else {
            LOG.atWarn().addKeyValue("correlationId", row.correlationId())
                    .log("Outbox event {} not published (attempt {}): {}", row.eventId(), attempts, message);
        }
    }
}
