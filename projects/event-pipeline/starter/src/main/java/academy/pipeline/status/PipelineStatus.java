package academy.pipeline.status;

import java.time.Duration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * What an operator needs to see: the outbox backlog and its age, parked events, and the
 * consumer's progress. The backlog's age is the first thing to alert on: it grows when the
 * relay or the broker is down, long before anyone notices missing effects.
 */
@Component
public class PipelineStatus {

    /**
     * @param oldestPendingAge how long the oldest PENDING row has waited; zero when none
     * @param duplicatesSkipped since this instance started
     * @param deadLettered since this instance started
     */
    public record Snapshot(long pending, long failed, long published, Duration oldestPendingAge, long processed, long duplicatesSkipped, long deadLettered) {}

    private final JdbcClient jdbc;
    private final PipelineMetrics metrics;

    public PipelineStatus(JdbcClient jdbc, PipelineMetrics metrics) {
        this.jdbc = jdbc;
        this.metrics = metrics;
    }

    public Snapshot snapshot() {
        record Outbox(long pending, long failed, long published, long oldestMillis) {}
        Outbox outbox = jdbc.sql("""
                select count(*) filter (where status = 'PENDING'),
                       count(*) filter (where status = 'FAILED'),
                       count(*) filter (where status = 'PUBLISHED'),
                       coalesce((extract(epoch from now() - min(created_at) filter (where status = 'PENDING')) * 1000)::bigint, 0)
                from outbox""")
                .query((rs, n) -> new Outbox(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4)))
                .single();
        long processed = jdbc.sql("select count(*) from processed_event").query(Long.class).single();
        return new Snapshot(outbox.pending(), outbox.failed(), outbox.published(), Duration.ofMillis(outbox.oldestMillis()),
                processed, metrics.duplicatesSkipped(), metrics.deadLetteredCount());
    }
}
