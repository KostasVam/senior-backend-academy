package academy.ratelimit;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/** Acceptance criterion ac-time: what the limiter does with the clocks it is given. */
class TimeSourceTest extends RedisTestSupport {

    /**
     * Two instances share a one-token-a-minute bucket, but B's clock is a minute behind A's. A
     * drains the bucket at its 60,000; B asks at its 0. When A asks again at 60,000, no time has
     * passed for the bucket: B's older timestamp must not make the same minute count again.
     */
    @Test
    void aLaggingClockAddsNoTokens() {
        TokenBucketPolicy onePerMinute = policy(1, 1, 60_000);
        ManualTimeSource clockA = new ManualTimeSource(START + 60_000);
        ManualTimeSource clockB = new ManualTimeSource(START);
        RateLimiter a = new RedisTokenBucket(client(5_000), onePerMinute, clockA, FailurePolicy.FAIL_CLOSED, PREFIX);
        RateLimiter b = new RedisTokenBucket(client(5_000), onePerMinute, clockB, FailurePolicy.FAIL_CLOSED, PREFIX);

        assertTrue(a.tryAcquire("alice").allowed());
        assertFalse(b.tryAcquire("alice").allowed(), "B, behind, sees an empty bucket");
        assertFalse(a.tryAcquire("alice").allowed(), "no time has passed for A: still empty");

        clockA.advance(java.time.Duration.ofMillis(60_000));
        assertTrue(a.tryAcquire("alice").allowed(), "a minute later on the newest clock: one token");
    }

    /** With the server's clock, every instance uses the same time, whatever its own clock says. */
    @Test
    void theServerClockServesEveryInstance() {
        TokenBucketPolicy onePerMinute = policy(1, 1, 60_000);
        RateLimiter a = new RedisTokenBucket(client(5_000), onePerMinute, TimeSource.redisServer(), FailurePolicy.FAIL_CLOSED, PREFIX);
        RateLimiter b = new RedisTokenBucket(client(5_000), onePerMinute, TimeSource.redisServer(), FailurePolicy.FAIL_CLOSED, PREFIX);
        assertTrue(a.tryAcquire("alice").allowed());
        Decision d = b.tryAcquire("alice");
        assertFalse(d.allowed());
        assertTrue(d.retryAfterMillis() > 50_000 && d.retryAfterMillis() <= 60_000, "about a minute: " + d.retryAfterMillis());
    }
}
