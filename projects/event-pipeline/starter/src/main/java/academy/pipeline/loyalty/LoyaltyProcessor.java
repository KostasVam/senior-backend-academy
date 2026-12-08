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
 * <p>It must be idempotent: the same event delivered twice changes the points once.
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
        // Stage "consumer": parse with OrderEvent.fromJson, apply the points once per event, and
        // call metrics.duplicateSkipped() for a duplicate.
        throw new UnsupportedOperationException("TODO: apply");
    }
}
