package academy.ratelimit;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Objects;
import redis.clients.jedis.UnifiedJedis;

/**
 * A token bucket per key, kept in Redis and shared by every instance that uses the same Redis,
 * key prefix and policy. Each decision is one call of the script token_bucket.lua.
 *
 * <p>The bucket of key {@code k} is stored under the Redis key {@code prefix + k}; the tests
 * inspect it there. What it holds is up to you.
 */
public final class RedisTokenBucket implements RateLimiter {

    /** The script, read from src/main/resources/academy/ratelimit/token_bucket.lua. */
    static final String SCRIPT = load("token_bucket.lua");

    private final UnifiedJedis redis;
    private final TokenBucketPolicy policy;
    private final TimeSource time;
    private final FailurePolicy onFailure;
    private final String prefix;
    private final LimiterMetrics metrics = new LimiterMetrics();

    /**
     * @param redis a client with connect and read timeouts set, and a pool with a maximum wait
     *     for a free connection: together they bound how long a request waits before the
     *     failure policy decides
     * @param prefix the start of every bucket key, such as {@code "rl:api:"}
     */
    public RedisTokenBucket(UnifiedJedis redis, TokenBucketPolicy policy, TimeSource time, FailurePolicy onFailure, String prefix) {
        this.redis = Objects.requireNonNull(redis);
        this.policy = Objects.requireNonNull(policy);
        this.time = Objects.requireNonNull(time);
        this.onFailure = Objects.requireNonNull(onFailure);
        this.prefix = Objects.requireNonNull(prefix);
    }

    @Override
    public Decision tryAcquire(String key, int permits) {
        // TODO (stage bucket): check the arguments, call the script with the key and the policy,
        // turn its reply into a Decision, and record it in the metrics.
        // TODO (stage failure): decide by the failure policy when Redis cannot be reached, and
        // survive a Redis that has forgotten the script.
        throw new UnsupportedOperationException("TODO: tryAcquire");
    }

    @Override
    public LimiterMetrics.Snapshot metrics() {
        return metrics.snapshot();
    }

    private static String load(String name) {
        try (InputStream in = RedisTokenBucket.class.getResourceAsStream(name)) {
            if (in == null) {
                throw new IllegalStateException("missing resource " + name);
            }
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
