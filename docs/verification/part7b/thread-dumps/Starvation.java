import java.util.concurrent.atomic.AtomicLong;

/**
 * Part 7B thread-dump evidence: starvation on an unfair intrinsic lock. "batch-exporter" holds
 * the lock for 100 ms at a time and asks for it again immediately after releasing it. Intrinsic
 * locks make no fairness promise, so the two "report-reader" threads may lose the race every
 * time. The program prints how often each thread got the lock, every two seconds, so that the
 * dumps can be compared with real progress counts. Exits by itself after 40 seconds.
 *
 *   java Starvation.java      (JDK 21)
 */
public class Starvation {
    static final class ReportCache {}

    static final ReportCache CACHE = new ReportCache();
    static final AtomicLong exporterTurns = new AtomicLong();
    static final AtomicLong readerTurns = new AtomicLong();

    static void exportForever() {
        while (true) {
            synchronized (CACHE) {
                exporterTurns.incrementAndGet();
                sleepQuietly(100); // the exporter's work while holding the cache
            }
            // no pause: the exporter asks for the lock again at once
        }
    }

    static void readForever() {
        while (true) {
            synchronized (CACHE) {
                readerTurns.incrementAndGet();
            }
            sleepQuietly(10);
        }
    }

    static void sleepQuietly(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public static void main(String[] args) throws Exception {
        Thread exporter = new Thread(Starvation::exportForever, "batch-exporter");
        exporter.setDaemon(true);
        exporter.start();
        Thread.sleep(50);
        for (int i = 1; i <= 2; i++) {
            Thread reader = new Thread(Starvation::readForever, "report-reader-" + i);
            reader.setDaemon(true);
            reader.start();
        }
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        for (int s = 2; s <= 40; s += 2) {
            Thread.sleep(2_000);
            System.out.println("t=" + s + "s exporter turns=" + exporterTurns.get() + " reader turns=" + readerTurns.get());
        }
        System.exit(0);
    }
}
