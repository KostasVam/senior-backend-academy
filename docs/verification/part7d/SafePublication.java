import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Model-answer code for concurrency-jmm-041 (Part 7D, P7D.3): publishing a rebuilt settings
 * object to request threads through a volatile field. The writer fills a fresh map, wraps it in
 * an immutable copy, and only then assigns the reference. Readers check an invariant that holds
 * in every published version: the map's "version" entry equals the object's version field.
 *
 * A passing run is not a proof; the proof is the happens-before argument in the question. This
 * run checks that the code compiles and behaves as described on JDK 21.
 *
 *   javac SafePublication.java && java SafePublication
 */
public class SafePublication {
    /** Immutable: final fields, an unmodifiable copy, and `this` does not escape the constructor. */
    static final class Settings {
        final int version;
        final Map<String, String> values;

        Settings(int version, Map<String, String> source) {
            this.version = version;
            this.values = Map.copyOf(source);
        }
    }

    static final class SettingsHolder {
        private volatile Settings current = new Settings(0, Map.of("version", "0"));

        void publish(Settings next) {
            current = next; // volatile write: everything the writer did before it is visible to a reader that sees it
        }

        Settings read() {
            return current; // volatile read
        }
    }

    public static void main(String[] args) throws InterruptedException {
        SettingsHolder holder = new SettingsHolder();
        AtomicBoolean running = new AtomicBoolean(true);
        AtomicLong reads = new AtomicLong(), violations = new AtomicLong();
        CountDownLatch go = new CountDownLatch(1);

        Thread[] readers = new Thread[4];
        for (int r = 0; r < readers.length; r++) {
            readers[r] = new Thread(() -> {
                try {
                    go.await();
                } catch (InterruptedException e) {
                    return;
                }
                while (running.get()) {
                    Settings s = holder.read(); // read the reference once, then use only that snapshot
                    String v = s.values.get("version");
                    if (v == null || Integer.parseInt(v) != s.version) violations.incrementAndGet();
                    reads.incrementAndGet();
                }
            });
            readers[r].start();
        }

        go.countDown();
        for (int version = 1; version <= 200_000; version++) {
            Map<String, String> fresh = new HashMap<>();
            for (int k = 0; k < 8; k++) fresh.put("key" + k, "value" + version);
            fresh.put("version", Integer.toString(version));
            holder.publish(new Settings(version, fresh));
        }
        running.set(false);
        for (Thread t : readers) t.join();

        System.out.println("published 200000 versions; last version read back: " + holder.read().version);
        System.out.println("reader checks: " + (reads.get() > 0 ? "more than 0" : "0") + ", violations: " + violations.get());
    }
}
