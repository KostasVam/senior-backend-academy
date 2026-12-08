package academy.ratelimit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/** Acceptance criterion ac-keys. */
class KeyIsolationTest extends RedisTestSupport {

    @Test
    void eachKeyHasItsOwnBucket() {
        RateLimiter limiter = limiter(policy(3, 1, 60_000));
        limiter.tryAcquire("alice", 3);
        assertFalse(limiter.tryAcquire("alice").allowed());
        Decision bob = limiter.tryAcquire("bob");
        assertTrue(bob.allowed(), "alice's empty bucket does not limit bob");
        assertEquals(2, bob.remaining());
        assertTrue(limiter.tryAcquire("alice:2").allowed(), "a key that starts like another is a different key");
    }

    @Test
    void storesEachBucketUnderThePrefixAndTheKey() {
        RateLimiter limiter = limiter(policy(3, 1, 60_000));
        limiter.tryAcquire("alice");
        limiter.tryAcquire("bob");
        assertTrue(admin.exists(PREFIX + "alice"));
        assertTrue(admin.exists(PREFIX + "bob"));
        assertEquals(2, admin.dbSize(), "one entry per key, nothing else");
    }

    @Test
    void limitersWithDifferentPrefixesDoNotShareBuckets() {
        RateLimiter perMinute = new RedisTokenBucket(client(5_000), policy(1, 1, 60_000), clock, FailurePolicy.FAIL_CLOSED, "rl:minute:");
        RateLimiter perHour = new RedisTokenBucket(client(5_000), policy(1, 1, 3_600_000), clock, FailurePolicy.FAIL_CLOSED, "rl:hour:");
        assertTrue(perMinute.tryAcquire("alice").allowed());
        assertTrue(perHour.tryAcquire("alice").allowed(), "a second policy for the same client has its own bucket");
    }
}
