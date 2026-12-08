package academy.ratelimit;

import java.util.concurrent.atomic.LongAdder;

/**
 * Operational counters for one limiter instance. A dashboard would export them (for example to
 * Prometheus) and alert on the degraded count: every degraded decision is a request the failure
 * policy decided instead of the bucket.
 */
public final class LimiterMetrics {

    private final LongAdder allowed = new LongAdder();
    private final LongAdder rejected = new LongAdder();
    private final LongAdder degraded = new LongAdder();
    private final LongAdder storeNanos = new LongAdder();

    public record Snapshot(long allowed, long rejected, long degraded, long storeNanos) {

        /** Mean time of one store call in microseconds, including any wait for a pooled connection; 0 before the first. */
        public long meanStoreMicros() {
            long calls = allowed + rejected;
            return calls == 0 ? 0 : storeNanos / calls / 1_000;
        }
    }

    /** Records a decision the bucket made, and how long the store took to make it. */
    public void record(Decision decision, long nanos) {
        if (decision.degraded()) {
            degraded.increment();
            return;
        }
        (decision.allowed() ? allowed : rejected).increment();
        storeNanos.add(nanos);
    }

    public Snapshot snapshot() {
        return new Snapshot(allowed.sum(), rejected.sum(), degraded.sum(), storeNanos.sum());
    }
}
