package academy.ratelimit;

import java.time.Duration;

/**
 * A token bucket: it holds at most {@code capacity} tokens and gains {@code refillTokens} every
 * {@code refillPeriod}, continuously (a third of the period adds a third of the tokens). A request
 * for n permits is admitted when the bucket holds at least n tokens, and then takes them.
 *
 * <p>So a client can send a burst of up to {@code capacity} requests at once, and over a long time
 * at most {@code refillTokens} per {@code refillPeriod} plus that one burst.
 *
 * <p>The limits keep the bucket arithmetic in whole numbers below 2^53, where the doubles of
 * Redis's Lua are exact: capacity × period in milliseconds is at most 10^6 × 86,400,000.
 */
public record TokenBucketPolicy(long capacity, long refillTokens, Duration refillPeriod) {

    public static final long MAX_CAPACITY = 1_000_000;
    public static final Duration MAX_PERIOD = Duration.ofDays(1);

    public TokenBucketPolicy {
        if (capacity < 1 || capacity > MAX_CAPACITY) {
            throw new IllegalArgumentException("capacity must be between 1 and " + MAX_CAPACITY + ": " + capacity);
        }
        if (refillTokens < 1 || refillTokens > capacity) {
            throw new IllegalArgumentException("refillTokens must be between 1 and the capacity: " + refillTokens);
        }
        if (refillPeriod == null || refillPeriod.toMillis() < 1 || refillPeriod.compareTo(MAX_PERIOD) > 0) {
            throw new IllegalArgumentException("refillPeriod must be between 1 ms and 1 day: " + refillPeriod);
        }
    }

    /** {@code perSecond} tokens a second, with a burst of the same size. */
    public static TokenBucketPolicy perSecond(long perSecond) {
        return new TokenBucketPolicy(perSecond, perSecond, Duration.ofSeconds(1));
    }

    public long refillPeriodMillis() {
        return refillPeriod.toMillis();
    }
}
