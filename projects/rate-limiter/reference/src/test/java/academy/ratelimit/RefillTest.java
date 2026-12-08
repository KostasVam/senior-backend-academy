package academy.ratelimit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/**
 * Acceptance criterion ac-refill, on the manual clock: every boundary is exact. The periods are
 * long (a token every 100 s, every minute, every 33.3 s) because a bucket's expiry runs on
 * Redis's real clock: with a short period, a slow test run could see a drained bucket expire and
 * come back full.
 */
class RefillTest extends RedisTestSupport {

    private RateLimiter drained(long capacity, long refillTokens, long periodMillis) {
        RateLimiter limiter = limiter(policy(capacity, refillTokens, periodMillis));
        assertTrue(limiter.tryAcquire("alice", (int) capacity).allowed());
        return limiter;
    }

    @Test
    void refillsContinuouslyAtTheConfiguredRate() {
        RateLimiter limiter = drained(10, 10, 1_000_000); // one token every 100 s

        clock.advance(Duration.ofMillis(99_999));
        Decision early = limiter.tryAcquire("alice");
        assertFalse(early.allowed(), "a millisecond short of a token");
        assertEquals(1, early.retryAfterMillis(), "one more millisecond");

        clock.advance(Duration.ofMillis(1));
        Decision onTime = limiter.tryAcquire("alice");
        assertTrue(onTime.allowed(), "exactly 100 s is one token");
        assertEquals(0, onTime.remaining());

        clock.advance(Duration.ofSeconds(350));
        assertEquals(2, limiter.tryAcquire("alice").remaining(), "3.5 tokens refilled, one taken, 2 whole left");
    }

    @Test
    void retryAfterShrinksAsTimePasses() {
        RateLimiter limiter = drained(10, 10, 1_000_000);
        assertEquals(100_000, limiter.tryAcquire("alice").retryAfterMillis());
        clock.advance(Duration.ofSeconds(40));
        assertEquals(60_000, limiter.tryAcquire("alice").retryAfterMillis());
        assertEquals(300_000, limiter.tryAcquire("alice", 3).retryAfterMillis() + 40_000, "three tokens: 300 s from the drain");
    }

    @Test
    void neverHoldsMoreThanItsCapacity() {
        RateLimiter limiter = drained(10, 10, 1_000_000);
        clock.advance(Duration.ofHours(5));
        Decision d = limiter.tryAcquire("alice");
        assertEquals(9, d.remaining(), "five idle hours refill to the capacity, no further");
        assertFalse(limiter.tryAcquire("alice", 10).allowed());
    }

    /**
     * Progress towards the next token is kept between requests: 36 s and then 24 s make one full
     * token of a 1-per-minute bucket, even though the request in between was rejected.
     */
    @Test
    void keepsPartialRefillBetweenRequests() {
        RateLimiter limiter = drained(1, 1, 60_000);
        clock.advance(Duration.ofSeconds(36));
        assertFalse(limiter.tryAcquire("alice").allowed());
        clock.advance(Duration.ofSeconds(24));
        assertTrue(limiter.tryAcquire("alice").allowed(), "36 s + 24 s is a whole token");
    }

    /** A token interval that is not a whole number of milliseconds: 3 tokens per 100 s, one every 33,333.3 ms. */
    @Test
    void handlesRatesThatAreNotWholeMilliseconds() {
        RateLimiter limiter = drained(3, 3, 100_000);
        clock.advance(Duration.ofSeconds(30));
        assertFalse(limiter.tryAcquire("alice").allowed(), "30 s is 0.9 of a token");
        clock.advance(Duration.ofSeconds(10));
        assertTrue(limiter.tryAcquire("alice").allowed(), "40 s is 1.2 tokens");
        clock.advance(Duration.ofSeconds(60));
        assertEquals(1, limiter.tryAcquire("alice").remaining(), "0.2 + 1.8 = 2 tokens, one taken");
    }
}
