import java.util.concurrent.atomic.AtomicLongArray;

/**
 * Part 7B thread-dump evidence: lock contention. Six "pricing" threads each spend about 2 ms of
 * CPU inside one shared intrinsic lock and a little time outside it. Every thread makes
 * progress, but at any moment one runs and the others queue for the lock. The program prints
 * each thread's completed quotes every two seconds. Exits by itself after 40 seconds.
 *
 *   java Contention.java      (JDK 21)
 */
public class Contention {
    static final class RateTable {
        double rate = 1.0;
    }

    static final RateTable RATES = new RateTable();
    static final int THREADS = 6;
    static final AtomicLongArray quotes = new AtomicLongArray(THREADS);

    static double spin(long nanos) {
        long end = System.nanoTime() + nanos;
        double x = 0;
        while (System.nanoTime() < end) x += Math.sqrt(x + 1);
        return x;
    }

    static void quoteForever(int id) {
        while (true) {
            synchronized (RATES) {
                RATES.rate = 1.0 + spin(2_000_000) * 1e-12; // about 2 ms of work under the lock
            }
            spin(200_000); // about 0.2 ms outside the lock
            quotes.incrementAndGet(id);
        }
    }

    public static void main(String[] args) throws Exception {
        for (int i = 0; i < THREADS; i++) {
            final int id = i;
            Thread t = new Thread(() -> quoteForever(id), "pricing-" + (i + 1));
            t.setDaemon(true);
            t.start();
        }
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        for (int s = 2; s <= 40; s += 2) {
            Thread.sleep(2_000);
            StringBuilder line = new StringBuilder("t=" + s + "s quotes per thread:");
            for (int i = 0; i < THREADS; i++) line.append(' ').append(quotes.get(i));
            System.out.println(line);
        }
        System.exit(0);
    }
}
