package academy.ratelimit.demo;

import academy.ratelimit.Decision;
import academy.ratelimit.FailurePolicy;
import academy.ratelimit.RateLimiter;
import academy.ratelimit.RedisTokenBucket;
import academy.ratelimit.TimeSource;
import academy.ratelimit.TokenBucketPolicy;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.Executors;
import redis.clients.jedis.ConnectionPoolConfig;
import redis.clients.jedis.DefaultJedisClientConfig;
import redis.clients.jedis.RedisClient;

/**
 * A tiny HTTP service behind the limiter, for the experiments. Run two on different ports
 * against the same Redis and send load to both:
 *
 * <pre>
 * mvn -q compile exec:java -Dexec.mainClass=academy.ratelimit.demo.DemoServer -Dexec.args=8081
 * </pre>
 *
 * <p>{@code GET /hello} with the header {@code X-Client-Id} answers 200, or 429 with
 * {@code Retry-After} (seconds) when the client's bucket is empty, or 503 when Redis cannot be
 * reached and the policy fails closed. {@code GET /metrics} shows this instance's counters. It
 * listens on 127.0.0.1 only.
 *
 * <p>Settings, from environment variables: {@code REDIS_HOST} (127.0.0.1), {@code REDIS_PORT}
 * (6379), {@code LIMIT_PER_SECOND} (5), {@code FAILURE_POLICY} (FAIL_OPEN or FAIL_CLOSED;
 * FAIL_OPEN), {@code TIME_SOURCE} (redis or system; redis).
 */
public final class DemoServer {

    public static void main(String[] args) throws IOException {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 8081;
        String redisHost = env("REDIS_HOST", "127.0.0.1");
        int redisPort = Integer.parseInt(env("REDIS_PORT", "6379"));
        long perSecond = Long.parseLong(env("LIMIT_PER_SECOND", "5"));
        FailurePolicy onFailure = FailurePolicy.valueOf(env("FAILURE_POLICY", "FAIL_OPEN"));
        TimeSource time = env("TIME_SOURCE", "redis").equals("system") ? TimeSource.system() : TimeSource.redisServer();

        // Every wait for Redis is bounded: connecting, reading, and waiting for one of the 8 pooled
        // connections. Past any of them, the failure policy decides.
        ConnectionPoolConfig pool = new ConnectionPoolConfig();
        pool.setMaxTotal(8);
        pool.setMaxWait(Duration.ofMillis(200));
        RedisClient redis = RedisClient.builder()
                .hostAndPort(redisHost, redisPort)
                .clientConfig(DefaultJedisClientConfig.builder().connectionTimeoutMillis(200).socketTimeoutMillis(200).build())
                .poolConfig(pool)
                .build();
        RateLimiter limiter = new RedisTokenBucket(redis, TokenBucketPolicy.perSecond(perSecond), time, onFailure, "rl:demo:");

        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), port), 0);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/hello", exchange -> hello(exchange, limiter));
        server.createContext("/metrics", exchange -> {
            var m = limiter.metrics();
            String body = "allowed " + m.allowed() + "\nrejected " + m.rejected() + "\ndegraded " + m.degraded()
                    + "\nmean_store_micros " + m.meanStoreMicros() + "\n";
            send(exchange, 200, body);
        });
        server.start();
        System.out.printf("Listening on http://127.0.0.1:%d (limit %d/s, %s, time from %s, Redis %s:%d)%n",
                port, perSecond, onFailure, env("TIME_SOURCE", "redis"), redisHost, redisPort);
    }

    private static void hello(HttpExchange exchange, RateLimiter limiter) throws IOException {
        String client = exchange.getRequestHeaders().getFirst("X-Client-Id");
        if (client == null || client.isBlank() || client.length() > 100) {
            send(exchange, 400, "Send an X-Client-Id header (1 to 100 characters).\n");
            return;
        }
        Decision d = limiter.tryAcquire(client);
        if (d.allowed()) {
            send(exchange, 200, "hello " + client + (d.degraded() ? " (limiter degraded)" : "") + "\n");
        } else if (d.degraded()) {
            exchange.getResponseHeaders().set("Retry-After", "1");
            send(exchange, 503, "The rate limiter is unavailable and fails closed.\n");
        } else {
            exchange.getResponseHeaders().set("Retry-After", Long.toString(Math.max(1, Math.ceilDiv(d.retryAfterMillis(), 1_000))));
            send(exchange, 429, "Too many requests.\n");
        }
    }

    private static void send(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static String env(String name, String fallback) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? fallback : value;
    }

    private DemoServer() {}
}
