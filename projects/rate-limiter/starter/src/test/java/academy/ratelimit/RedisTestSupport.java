package academy.ratelimit;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.utility.DockerImageName;
import redis.clients.jedis.DefaultJedisClientConfig;
import redis.clients.jedis.Jedis;
import redis.clients.jedis.RedisClient;
import redis.clients.jedis.UnifiedJedis;

/**
 * Starts Redis in a container once for the whole test run and empties it before each test. Each
 * {@link #limiter} is a separate instance with its own connection pool, as separate application
 * instances would have. The tests use a {@link ManualTimeSource}, so refill is exact. Expiry still
 * runs on Redis's real clock; the tests use refill periods of a minute or more so that it cannot
 * interfere, except where a test uses the Redis server's clock on purpose.
 *
 * <p>Needs Docker (or another Testcontainers-compatible runtime). Testcontainers removes the
 * containers it started when the tests end; it does not touch any other container.
 */
abstract class RedisTestSupport {

    /** Pinned image, so every run uses the same Redis. */
    static final GenericContainer<?> REDIS = new GenericContainer<>(DockerImageName.parse("redis:8.2.3")).withExposedPorts(6379);

    static {
        REDIS.start();
    }

    static final String PREFIX = "rl:test:";
    static final long START = 1_700_000_000_000L;

    final ManualTimeSource clock = new ManualTimeSource(START);
    private final List<AutoCloseable> opened = new ArrayList<>();
    /** A plain connection for inspecting and controlling Redis (TTL, CLIENT PAUSE, SCRIPT FLUSH). */
    Jedis admin;

    @BeforeEach
    void emptyRedis() {
        admin = new Jedis(REDIS.getHost(), REDIS.getMappedPort(6379), 5_000);
        opened.add(admin);
        admin.flushAll();
    }

    @AfterEach
    void closeClients() throws Exception {
        for (AutoCloseable c : opened) {
            c.close();
        }
    }

    /** A pooled client with connect and read timeouts. */
    UnifiedJedis client(int timeoutMillis) {
        return client(REDIS.getHost(), REDIS.getMappedPort(6379), timeoutMillis);
    }

    UnifiedJedis client(String host, int port, int timeoutMillis) {
        RedisClient c = RedisClient.builder()
                .hostAndPort(host, port)
                .clientConfig(DefaultJedisClientConfig.builder()
                        .connectionTimeoutMillis(timeoutMillis)
                        .socketTimeoutMillis(timeoutMillis)
                        .build())
                .build();
        opened.add(c);
        return c;
    }

    /** A new limiter instance on the test clock, failing closed. */
    RateLimiter limiter(TokenBucketPolicy policy) {
        return new RedisTokenBucket(client(5_000), policy, clock, FailurePolicy.FAIL_CLOSED, PREFIX);
    }

    static TokenBucketPolicy policy(long capacity, long refillTokens, long periodMillis) {
        return new TokenBucketPolicy(capacity, refillTokens, java.time.Duration.ofMillis(periodMillis));
    }
}
