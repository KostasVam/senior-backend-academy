package academy.ratelimit.demo;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.LongAdder;

/**
 * Sends a bounded burst of requests to one or more demo servers and counts the answers.
 *
 * <pre>
 * mvn -q compile exec:java -Dexec.mainClass=academy.ratelimit.demo.LoadClient \
 *     -Dexec.args="500 16 2 http://127.0.0.1:8081 http://127.0.0.1:8082"
 * </pre>
 *
 * <p>Arguments: total requests (at most 10,000), concurrency (at most 64), number of client ids
 * (client-0, client-1, …), then the server URLs. Requests cycle through the client ids, and each
 * client's requests alternate between the servers. Only 127.0.0.1 and localhost are accepted:
 * this is a local experiment.
 */
public final class LoadClient {

    public static void main(String[] args) throws Exception {
        if (args.length < 4) {
            System.err.println("usage: LoadClient <requests> <concurrency> <clients> <url>...");
            System.exit(2);
        }
        int total = bounded(args[0], 1, 10_000, "requests");
        int concurrency = bounded(args[1], 1, 64, "concurrency");
        int clients = bounded(args[2], 1, 1_000, "clients");
        List<URI> servers = java.util.Arrays.stream(args, 3, args.length).map(u -> URI.create(u + "/hello")).toList();
        for (URI u : servers) {
            if (!List.of("127.0.0.1", "localhost").contains(u.getHost())) {
                throw new IllegalArgumentException("only local servers: " + u);
            }
        }

        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
        Map<String, LongAdder> counts = new ConcurrentHashMap<>();
        Semaphore slots = new Semaphore(concurrency);
        long start = System.nanoTime();
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < total; i++) {
                URI server = servers.get((i / clients) % servers.size()); // every client reaches every server
                String client = "client-" + (i % clients);
                slots.acquire();
                pool.submit(() -> {
                    try {
                        HttpRequest request = HttpRequest.newBuilder(server).header("X-Client-Id", client).timeout(Duration.ofSeconds(5)).build();
                        int status = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
                        counts.computeIfAbsent(server.getPort() + " " + client + " " + status, k -> new LongAdder()).increment();
                    } catch (Exception e) {
                        counts.computeIfAbsent(server.getPort() + " " + client + " error", k -> new LongAdder()).increment();
                    } finally {
                        slots.release();
                    }
                });
            }
        }
        long millis = Duration.ofNanos(System.nanoTime() - start).toMillis();
        System.out.printf("%d requests in %d ms%n", total, millis);
        System.out.println("port client status count");
        new TreeMap<>(counts).forEach((k, v) -> System.out.println(k + " " + v.sum()));
    }

    private static int bounded(String value, int min, int max, String name) {
        int n = Integer.parseInt(value);
        if (n < min || n > max) {
            throw new IllegalArgumentException(name + " must be between " + min + " and " + max);
        }
        return n;
    }

    private LoadClient() {}
}
