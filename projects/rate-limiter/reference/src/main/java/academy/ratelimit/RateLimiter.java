package academy.ratelimit;

/** A rate limiter keyed by client or scope. Implementations are thread-safe. */
public interface RateLimiter {

    /**
     * Takes {@code permits} tokens from the bucket of {@code key} if it holds that many, all or
     * nothing.
     *
     * @throws IllegalArgumentException if the key is null or blank, or {@code permits} is below 1
     *     or above the capacity (such a request could never be admitted)
     */
    Decision tryAcquire(String key, int permits);

    default Decision tryAcquire(String key) {
        return tryAcquire(key, 1);
    }

    /** Counts of the decisions this instance made. */
    LimiterMetrics.Snapshot metrics();
}
