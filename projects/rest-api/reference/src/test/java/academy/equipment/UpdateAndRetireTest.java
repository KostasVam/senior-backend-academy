package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import tools.jackson.databind.JsonNode;

/** Acceptance criteria ac-update, ac-retire and ac-concurrent-update. */
class UpdateAndRetireTest extends ApiTestSupport {

    private static Map<String, Object> change(String name, int quantity, long version) {
        return Map.of("name", name, "category", "monitor", "quantity", quantity, "version", version);
    }

    // ac-update ------------------------------------------------------------------------------

    @Test
    void updatesWithTheCurrentVersion() {
        JsonNode item = created("LAP-0001");
        String url = base + "/" + item.path("id").asString();
        Response r = send("PUT", url, change("Renamed", 7, 0));
        assertEquals(200, r.status(), () -> r.body().toString());
        assertEquals("Renamed", r.body().path("name").asString());
        assertEquals("monitor", r.body().path("category").asString());
        assertEquals(7, r.body().path("quantity").asInt());
        assertEquals(1, r.body().path("version").asLong(), "each update increments the version");
        assertEquals("\"1\"", r.etag(), "the ETag follows the version");
        assertEquals("LAP-0001", r.body().path("assetTag").asString(), "the asset tag does not change");
        assertNotEquals(item.path("updatedAt"), r.body().path("updatedAt"));
        assertEquals(r.body(), get("/" + item.path("id").asString()).body());
    }

    @Test
    void rejectsInvalidUpdate() {
        String url = base + "/" + created("LAP-0002").path("id").asString();
        Response r = send("PUT", url, Map.of("name", "", "category", "laptop", "quantity", -3));
        assertEquals(400, r.status());
        assertTrue(namesField(r, "name") && namesField(r, "quantity") && namesField(r, "version"), r.body().toString());
        Response unknown = send("PUT", url, Map.of("name", "X", "category", "spaceship", "quantity", 1, "version", 0));
        assertEquals(400, unknown.status());
        assertTrue(namesField(unknown, "category"), unknown.body().toString());
        assertEquals(0, send("GET", url, null).body().path("version").asLong(), "nothing changed");
    }

    // ac-concurrent-update -------------------------------------------------------------------

    @Test
    void rejectsAStaleVersionAndKeepsTheNewerValue() {
        String url = base + "/" + created("LAP-0003").path("id").asString();
        assertEquals(200, send("PUT", url, change("First", 5, 0)).status());
        Response stale = send("PUT", url, change("Second", 9, 0));
        assertEquals(409, stale.status());
        assertEquals("stale-version", problemType(stale));
        JsonNode now = send("GET", url, null).body();
        assertEquals("First", now.path("name").asString(), "the stale write did not overwrite the newer one");
        assertEquals(1, now.path("version").asLong());
    }

    /**
     * Eight clients each add 1 to the quantity ten times, re-reading and retrying when their
     * version is stale. With optimistic locking no increment is lost. (A version check that is
     * missing or not atomic may still pass this test on a lucky run; the stale-version test above
     * is the deterministic check.)
     */
    @Test
    @Timeout(value = 120, unit = TimeUnit.SECONDS)
    void concurrentIncrementsAreNotLost() throws Exception {
        String url = base + "/" + created("LAP-0004").path("id").asString();
        int threads = 8;
        int increments = 10;
        AtomicInteger conflicts = new AtomicInteger();
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        try {
            for (int t = 0; t < threads; t++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    for (int done = 0; done < increments; ) {
                        JsonNode current = send("GET", url, null).body();
                        Response r = send("PUT", url, change("Counter", current.path("quantity").asInt() + 1, current.path("version").asLong()));
                        if (r.status() == 200) {
                            done++;
                        } else if (r.status() == 409) {
                            conflicts.incrementAndGet();
                        } else {
                            throw new AssertionError("unexpected " + r.status() + ": " + r.body());
                        }
                    }
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> f : futures) {
                f.get();
            }
        } finally {
            pool.shutdownNow();
        }
        JsonNode end = send("GET", url, null).body();
        assertEquals(1 + threads * increments, end.path("quantity").asInt(), "lost updates (" + conflicts.get() + " conflicts seen)");
        assertEquals(threads * increments, end.path("version").asLong());
    }

    // ac-retire ------------------------------------------------------------------------------

    @Test
    void deleteRetiresAndIsIdempotent() {
        JsonNode item = created("LAP-0005");
        String url = base + "/" + item.path("id").asString();
        assertEquals(204, send("DELETE", url, null).status());
        JsonNode after = send("GET", url, null).body();
        assertEquals("RETIRED", after.path("status").asString(), "the record stays, retired");
        assertEquals(204, send("DELETE", url, null).status(), "a second DELETE changes nothing and succeeds");
        assertEquals(after, send("GET", url, null).body());
        assertEquals(1, rows());
    }

    /**
     * Eight clients retire the same item at the same moment, as clients retrying after a timeout
     * might. Every one gets 204, and the item is retired once.
     *
     * <p>To make the requests overlap on every run rather than by luck, the test holds a SHARE
     * lock on the table: reads still work, but every write waits. It releases the lock only when
     * all eight requests are waiting in PostgreSQL, so each one has done whatever it reads first.
     */
    @Test
    @Timeout(value = 60, unit = TimeUnit.SECONDS)
    void concurrentRetirementsAllSucceed() throws Exception {
        String url = base + "/" + created("LAP-0007").path("id").asString();
        int clients = 8;
        ExecutorService pool = Executors.newFixedThreadPool(clients);
        List<Future<Integer>> results = new ArrayList<>();
        try (Connection lock = app.getBean(DataSource.class).getConnection()) {
            lock.setAutoCommit(false);
            try (Statement st = lock.createStatement()) {
                st.execute("lock table equipment in share mode");
            }
            for (int t = 0; t < clients; t++) {
                results.add(pool.submit(() -> send("DELETE", url, null).status()));
            }
            waitUntilBlocked(clients);
            lock.commit();
        }
        try {
            for (Future<Integer> f : results) {
                assertEquals(204, f.get(), "every DELETE succeeds");
            }
        } finally {
            pool.shutdownNow();
        }
        JsonNode after = send("GET", url, null).body();
        assertEquals("RETIRED", after.path("status").asString());
        assertEquals(1, after.path("version").asLong(), "retired once");
    }

    /** Waits (at most 10 s) until this many sessions wait for a lock. */
    private static void waitUntilBlocked(int sessions) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (System.nanoTime() < deadline) {
            Integer waiting = jdbc.queryForObject(
                    "select count(*) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'", Integer.class);
            if (waiting != null && waiting >= sessions) {
                return;
            }
            Thread.sleep(20);
        }
    }

    @Test
    void aRetiredAssetTagStaysTaken() {
        String url = base + "/" + created("LAP-0006").path("id").asString();
        send("DELETE", url, null);
        assertEquals(409, post(item("LAP-0006", "Reuse", "laptop", 1)).status());
    }
}
