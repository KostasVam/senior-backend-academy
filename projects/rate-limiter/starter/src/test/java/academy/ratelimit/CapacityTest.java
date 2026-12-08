package academy.ratelimit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/**
 * Acceptance criteria ac-capacity and ac-metrics. The clock does not move in these tests. The
 * refill periods are a minute, so the buckets' expiry (which runs on Redis's real clock) cannot
 * interfere however slowly the test runs.
 */
class CapacityTest extends RedisTestSupport {

    @Test
    void aNewClientStartsWithAFullBucket() {
        RateLimiter limiter = limiter(policy(5, 1, 60_000));
        for (int expectedRemaining = 4; expectedRemaining >= 0; expectedRemaining--) {
            Decision d = limiter.tryAcquire("alice");
            assertTrue(d.allowed(), "a burst up to the capacity is admitted");
            assertEquals(expectedRemaining, d.remaining());
            assertEquals(0, d.retryAfterMillis());
            assertFalse(d.degraded());
        }
    }

    @Test
    void anEmptyBucketRejectsAndSaysWhenToRetry() {
        RateLimiter limiter = limiter(policy(5, 1, 60_000));
        for (int i = 0; i < 5; i++) {
            limiter.tryAcquire("alice");
        }
        Decision d = limiter.tryAcquire("alice");
        assertFalse(d.allowed());
        assertEquals(0, d.remaining());
        assertEquals(60_000, d.retryAfterMillis(), "one token takes one refill period");
        assertFalse(limiter.tryAcquire("alice").allowed(), "rejections take nothing and give nothing");
    }

    @Test
    void severalPermitsAreAllOrNothing() {
        RateLimiter limiter = limiter(policy(10, 1, 60_000));
        Decision seven = limiter.tryAcquire("alice", 7);
        assertTrue(seven.allowed());
        assertEquals(3, seven.remaining());

        Decision four = limiter.tryAcquire("alice", 4);
        assertFalse(four.allowed(), "4 permits from 3 tokens");
        assertEquals(3, four.remaining(), "a rejected request takes nothing");
        assertEquals(60_000, four.retryAfterMillis(), "one token missing");

        assertTrue(limiter.tryAcquire("alice", 3).allowed());
    }

    @Test
    void rejectsRequestsThatCouldNeverBeAdmitted() {
        RateLimiter limiter = limiter(policy(10, 1, 60_000));
        assertThrows(IllegalArgumentException.class, () -> limiter.tryAcquire("alice", 0));
        assertThrows(IllegalArgumentException.class, () -> limiter.tryAcquire("alice", 11));
        assertThrows(IllegalArgumentException.class, () -> limiter.tryAcquire(" "));
        assertThrows(IllegalArgumentException.class, () -> limiter.tryAcquire(null));
        assertThrows(IllegalArgumentException.class, () -> new TokenBucketPolicy(0, 1, Duration.ofSeconds(1)));
        assertThrows(IllegalArgumentException.class, () -> new TokenBucketPolicy(10, 11, Duration.ofSeconds(1)));
        assertThrows(IllegalArgumentException.class, () -> new TokenBucketPolicy(10, 1, Duration.ZERO));
        assertThrows(IllegalArgumentException.class, () -> new TokenBucketPolicy(10, 1, Duration.ofDays(2)));
    }

    @Test
    void countsItsDecisions() {
        RateLimiter limiter = limiter(policy(3, 1, 60_000));
        for (int i = 0; i < 5; i++) {
            limiter.tryAcquire("alice");
        }
        LimiterMetrics.Snapshot m = limiter.metrics();
        assertEquals(3, m.allowed());
        assertEquals(2, m.rejected());
        assertEquals(0, m.degraded());
        assertTrue(m.storeNanos() > 0, "store time is measured");
    }
}
