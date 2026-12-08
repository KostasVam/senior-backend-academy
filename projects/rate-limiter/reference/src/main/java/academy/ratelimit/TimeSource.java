package academy.ratelimit;

import java.util.OptionalLong;

/**
 * Where "now" comes from. Every instance sharing a bucket must agree on time, or a refill is
 * computed from two different clocks.
 *
 * <ul>
 *   <li>{@link #redisServer()}: the script reads the Redis server's clock. One clock for every
 *       instance, at no extra round trip; it moves if the server's clock is adjusted, and a
 *       failover may switch to a replica's clock.
 *   <li>{@link #system()}: each instance's own clock. Instances drift apart unless synchronised.
 *   <li>{@link ManualTimeSource}: a clock the tests move by hand, for deterministic refill tests.
 * </ul>
 */
@FunctionalInterface
public interface TimeSource {

    /** Milliseconds since the epoch, or empty to let the script read the Redis server's clock. */
    OptionalLong nowMillis();

    static TimeSource redisServer() {
        return OptionalLong::empty;
    }

    static TimeSource system() {
        return () -> OptionalLong.of(System.currentTimeMillis());
    }
}
