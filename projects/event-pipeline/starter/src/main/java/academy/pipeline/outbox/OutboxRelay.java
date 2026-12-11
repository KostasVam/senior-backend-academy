package academy.pipeline.outbox;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Polls the outbox and publishes PENDING rows through the {@link EventPublisher}.
 *
 * <p>The contract (README.md, and the tests):
 * <ul>
 *   <li>A row becomes PUBLISHED only after the publisher returned. If the process dies in
 *       between (an Error, not an exception), the row is still PENDING afterwards.</li>
 *   <li>A publication that throws an exception counts as an attempt: attempts + 1 and
 *       last_error are stored. A retriable {@link PublishException} (the broker unavailable or
 *       slow) never makes the row FAILED; any other failure does at maxAttempts, and a FAILED
 *       row is not tried again.</li>
 *   <li>No event may reach Kafka before an earlier event of the same order, also when a
 *       publication fails and when two relays run at the same time.</li>
 *   <li>Stage "operate": each row's correlation_id, traceparent and tracestate reach the
 *       publisher in the {@link OutboxRow}, and the failure log lines carry the correlation id.</li>
 * </ul>
 */
@Component
public class OutboxRelay {

    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final EventPublisher publisher;
    private final RelaySettings settings;

    public OutboxRelay(JdbcClient jdbc, PlatformTransactionManager transactions, EventPublisher publisher, RelaySettings settings) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(transactions);
        this.publisher = publisher;
        this.settings = settings;
    }

    /**
     * One round: publishes up to {@code batchSize} pending rows, oldest first, and returns how
     * many were published.
     */
    public int relayOnce() {
        throw new UnsupportedOperationException("TODO: relayOnce");
    }
}
