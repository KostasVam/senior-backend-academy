package academy.ratelimit;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import redis.clients.jedis.args.ClientPauseMode;

/** Acceptance criterion ac-atomic: several instances, one bucket, never more than the policy. */
class AtomicityTest extends RedisTestSupport {

    /**
     * Ten requests from two instances arrive while Redis holds every write back (CLIENT PAUSE
     * WRITE lets reads through). A limiter that reads the bucket, decides in Java and writes the
     * result sees ten full buckets and admits all ten. One atomic script per request admits three.
     * The overlap is forced: it does not depend on how the threads happen to be scheduled, as long
 * as ten requests can send their first command within the second the test waits.
     */
    @Test
    @Timeout(value = 60, unit = TimeUnit.SECONDS)
    void requestsHeldBackTogetherStillAdmitOnlyTheCapacity() throws Exception {
        TokenBucketPolicy policy = policy(3, 1, 3_600_000);
        List<RateLimiter> instances = List.of(limiter(policy), limiter(policy));
        ExecutorService pool = Executors.newFixedThreadPool(10);
        List<Future<Decision>> results = new ArrayList<>();
        try {
            admin.clientPause(10_000, ClientPauseMode.WRITE);
            for (int i = 0; i < 10; i++) {
                RateLimiter instance = instances.get(i % 2);
                results.add(pool.submit(() -> instance.tryAcquire("alice")));
            }
            Thread.sleep(1_000); // time for every request to send what it sends first
            admin.clientUnpause();
            long admitted = 0;
            for (Future<Decision> f : results) {
                if (f.get().allowed()) {
                    admitted++;
                }
            }
            assertEquals(3, admitted, "requests admitted from a bucket of 3");
        } finally {
            admin.clientUnpause();
            pool.shutdownNow();
        }
    }

    /**
     * Four instances with eight threads each send 1,600 requests for one key as fast as they can.
     * The clock does not move, so exactly the capacity may be admitted. (Unlike the test above,
     * this one relies on contention to expose a race: it is a stress test.)
     */
    @Test
    @Timeout(value = 120, unit = TimeUnit.SECONDS)
    void concurrentRequestsFromManyInstancesNeverExceedTheCapacity() throws Exception {
        TokenBucketPolicy policy = policy(100, 1, 3_600_000);
        int instances = 4;
        int threadsPerInstance = 8;
        int requestsPerThread = 50;
        ExecutorService pool = Executors.newFixedThreadPool(instances * threadsPerInstance);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> admittedPerThread = new ArrayList<>();
        try {
            for (int i = 0; i < instances; i++) {
                RateLimiter instance = limiter(policy);
                for (int t = 0; t < threadsPerInstance; t++) {
                    admittedPerThread.add(pool.submit(() -> {
                        start.await();
                        int admitted = 0;
                        for (int r = 0; r < requestsPerThread; r++) {
                            if (instance.tryAcquire("alice").allowed()) {
                                admitted++;
                            }
                        }
                        return admitted;
                    }));
                }
            }
            start.countDown();
            int total = 0;
            for (Future<Integer> f : admittedPerThread) {
                total += f.get();
            }
            assertEquals(100, total, "1,600 requests for a bucket of 100");
        } finally {
            pool.shutdownNow();
        }
    }
}
