package academy.ratelimit;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.logging.Level;
import java.util.logging.Logger;
import redis.clients.jedis.UnifiedJedis;
import redis.clients.jedis.exceptions.JedisBusyException;
import redis.clients.jedis.exceptions.JedisConnectionException;
import redis.clients.jedis.exceptions.JedisDataException;
import redis.clients.jedis.exceptions.JedisException;
import redis.clients.jedis.exceptions.JedisNoScriptException;

/**
 * A token bucket per key, kept in Redis and shared by every instance that uses the same Redis,
 * key prefix and policy. Each decision is one atomic script call (token_bucket.lua).
 *
 * <p>What it guarantees: with one Redis primary, the buckets never admit more than the policy
 * allows, however many instances call concurrently, as long as they agree on the time (see
 * {@link TimeSource}), and with Redis's clock, which runs the expiry. What it does not: during a
 * failover to a replica that missed recent writes, or while Redis is unavailable (see
 * {@link FailurePolicy}), more may be admitted. A request that times out may still have been
 * applied by Redis.
 *
 * <p>The bucket of key {@code k} is the Redis hash {@code prefix + k} with the fields
 * {@code units} and {@code ts}; it expires when it would be full again.
 */
public final class RedisTokenBucket implements RateLimiter {

    private static final Logger LOG = Logger.getLogger(RedisTokenBucket.class.getName());
    static final String SCRIPT = load("token_bucket.lua");
    static final String SHA = sha1(SCRIPT);

    private final UnifiedJedis redis;
    private final TokenBucketPolicy policy;
    private final TimeSource time;
    private final FailurePolicy onFailure;
    private final String prefix;
    private final LimiterMetrics metrics = new LimiterMetrics();

    /**
     * @param redis a client with connect and read timeouts set, and a pool with a maximum wait
     *     for a free connection: together they bound how long a request waits before the
     *     failure policy decides (about one read timeout per call; two when the script must be
     *     sent again)
     * @param prefix the start of every bucket key, such as {@code "rl:api:"}; limiters with
     *     different policies need different prefixes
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
        if (key == null || key.isBlank()) {
            throw new IllegalArgumentException("the key must not be blank");
        }
        if (permits < 1 || permits > policy.capacity()) {
            throw new IllegalArgumentException("permits must be between 1 and the capacity " + policy.capacity() + ": " + permits);
        }
        List<String> keys = List.of(prefix + key);
        List<String> args = List.of(
                Long.toString(policy.capacity()),
                Long.toString(policy.refillTokens()),
                Long.toString(policy.refillPeriodMillis()),
                Integer.toString(permits),
                Long.toString(time.nowMillis().orElse(-1)));
        long start = System.nanoTime();
        Decision decision;
        try {
            List<?> reply = (List<?>) run(keys, args);
            decision = new Decision((Long) reply.get(0) == 1L, (Long) reply.get(1), (Long) reply.get(2), false);
        } catch (JedisException e) {
            if (!unavailable(e)) {
                throw e; // a script error or another bug: it must surface, not hide behind the policy
            }
            LOG.log(Level.WARNING, "Rate limiter store unavailable; failing {0}: {1}", new Object[] {onFailure, e.getMessage()});
            decision = Decision.degraded(onFailure == FailurePolicy.FAIL_OPEN);
        }
        metrics.record(decision, System.nanoTime() - start);
        return decision;
    }

    /**
     * Whether Redis could not serve the request, as opposed to a bug: refused, broken or timed
     * out connections; a Redis that is busy running a slow script, still loading its data after
     * a restart, or a read-only replica after a failover; no pooled connection within the pool's
     * maximum wait.
     */
    static boolean unavailable(JedisException e) {
        if (e instanceof JedisConnectionException || e instanceof JedisBusyException) {
            return true;
        }
        if (e instanceof JedisDataException) {
            String m = String.valueOf(e.getMessage());
            return m.startsWith("LOADING") || m.startsWith("READONLY") || m.startsWith("MASTERDOWN");
        }
        return e.getCause() instanceof NoSuchElementException; // Jedis's wrapper for an exhausted pool
    }

    /**
     * EVALSHA sends only the script's hash. Redis forgets its script cache when it restarts (or
     * on SCRIPT FLUSH); then EVAL sends the whole script once, which also caches it again.
     */
    // MISTAKE: the script is loaded once and only its hash is sent afterwards. After a Redis
    // restart (or SCRIPT FLUSH) the server answers NOSCRIPT, and every request fails.
    private volatile boolean loaded;

    private Object run(List<String> keys, List<String> args) {
        if (!loaded) {
            redis.scriptLoad(SCRIPT);
            loaded = true;
        }
        return redis.evalsha(SHA, keys, args);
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

    private static String sha1(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-1").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
