package academy.ratelimit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.ServerSocket;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import redis.clients.jedis.args.ClientPauseMode;

/** Acceptance criterion ac-failure: explicit behaviour when Redis cannot answer. */
class FailureTest extends RedisTestSupport {

    /** A local port with nothing listening: connections are refused at once. */
    private static int closedPort() throws IOException {
        try (ServerSocket s = new ServerSocket(0)) {
            return s.getLocalPort();
        }
    }

    private RateLimiter unreachable(FailurePolicy policy) throws IOException {
        return new RedisTokenBucket(client("localhost", closedPort(), 300), policy(5, 1, 60_000), clock, policy, PREFIX);
    }

    @Test
    void failClosedRejectsWhenRedisIsUnreachable() throws IOException {
        RateLimiter limiter = unreachable(FailurePolicy.FAIL_CLOSED);
        Decision d = limiter.tryAcquire("alice");
        assertFalse(d.allowed());
        assertTrue(d.degraded(), "the decision says the store did not make it");
        assertEquals(1, limiter.metrics().degraded());
        assertEquals(0, limiter.metrics().rejected(), "a degraded decision is not counted as a bucket rejection");
    }

    @Test
    void failOpenAdmitsWhenRedisIsUnreachable() throws IOException {
        RateLimiter limiter = unreachable(FailurePolicy.FAIL_OPEN);
        Decision d = limiter.tryAcquire("alice");
        assertTrue(d.allowed());
        assertTrue(d.degraded());
        assertEquals(1, limiter.metrics().degraded());
        assertEquals(0, limiter.metrics().allowed());
    }

    /**
     * Redis stops answering for 1.5 s (CLIENT PAUSE). A limiter with a 300 ms read timeout
     * decides by its policy within well under that, and works normally once Redis answers again.
     */
    @Test
    @Timeout(value = 30, unit = TimeUnit.SECONDS)
    void aSlowRedisIsBoundedByTheTimeoutAndTheLimiterRecovers() throws InterruptedException {
        RateLimiter limiter = new RedisTokenBucket(client(300), policy(5, 1, 60_000), clock, FailurePolicy.FAIL_OPEN, PREFIX);
        assertFalse(limiter.tryAcquire("alice").degraded(), "connected before the pause");

        admin.clientPause(1_500, ClientPauseMode.ALL);
        long start = System.nanoTime();
        Decision during = limiter.tryAcquire("alice");
        long waitedMillis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
        assertTrue(during.degraded() && during.allowed(), "fails open while Redis does not answer");
        assertTrue(waitedMillis < 1_200, "the read timeout bounds the wait: " + waitedMillis + " ms");

        Thread.sleep(2_000);
        Decision after = limiter.tryAcquire("alice");
        assertFalse(after.degraded(), "back to normal without a restart");
    }

    /**
     * After a Redis restart, the server has forgotten its loaded scripts. The limiter must notice
     * (NOSCRIPT) and send the script again rather than fail every request.
     */
    @Test
    void survivesTheLossOfTheScriptCache() {
        RateLimiter limiter = limiter(policy(5, 1, 60_000));
        assertTrue(limiter.tryAcquire("alice").allowed());
        admin.scriptFlush();
        Decision d = limiter.tryAcquire("alice");
        assertTrue(d.allowed());
        assertFalse(d.degraded());
        assertEquals(3, d.remaining(), "the bucket itself was kept");
    }
}
