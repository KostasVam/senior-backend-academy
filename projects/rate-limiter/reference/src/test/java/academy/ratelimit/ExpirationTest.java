package academy.ratelimit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/**
 * Acceptance criterion ac-expiry: a bucket's state expires when the bucket would be full again,
 * so idle clients cost no memory and a missing bucket means the same as a full one.
 */
class ExpirationTest extends RedisTestSupport {

    @Test
    void everyBucketExpiresWhenItWouldBeFullAgain() {
        RateLimiter limiter = limiter(policy(10, 10, 1_000)); // one token every 100 ms
        limiter.tryAcquire("alice", 3);
        long ttl = admin.pttl(PREFIX + "alice");
        assertTrue(ttl > 0 && ttl <= 300, "three tokens missing: full again within 300 ms, TTL " + ttl);

        limiter.tryAcquire("bob", 10);
        long drained = admin.pttl(PREFIX + "bob");
        assertTrue(drained > 300 && drained <= 1_000, "empty: full again within 1 s, TTL " + drained);
    }

    @Test
    void aRejectedRequestKeepsTheExpiry() {
        RateLimiter limiter = limiter(policy(1, 1, 60_000));
        limiter.tryAcquire("alice");
        limiter.tryAcquire("alice");
        long ttl = admin.pttl(PREFIX + "alice");
        assertTrue(ttl > 0 && ttl <= 60_000, "TTL " + ttl);
    }

    /**
     * Uses the Redis server's clock and real time: the bucket is drained, the test waits past its
     * TTL, and the next request finds no state and a full bucket.
     */
    @Test
    void anExpiredBucketStartsFullAgain() throws InterruptedException {
        RateLimiter limiter = new RedisTokenBucket(client(5_000), policy(5, 5, 200), TimeSource.redisServer(), FailurePolicy.FAIL_CLOSED, PREFIX);
        assertTrue(limiter.tryAcquire("alice", 5).allowed());
        assertFalse(limiter.tryAcquire("alice").allowed());
        Thread.sleep(400);
        assertFalse(admin.exists(PREFIX + "alice"), "the state expired");
        Decision d = limiter.tryAcquire("alice");
        assertTrue(d.allowed());
        assertEquals(4, d.remaining());
    }
}
