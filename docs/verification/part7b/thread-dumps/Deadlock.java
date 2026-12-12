import java.util.concurrent.CountDownLatch;

/**
 * Part 7B thread-dump evidence: a lock-ordering deadlock between two intrinsic locks.
 * "transfer-worker" takes LedgerLock then AuditLock; "audit-worker" takes them in the other
 * order. A latch makes sure both hold their first lock before asking for the second, so the
 * deadlock happens on every run. The process exits by itself after 40 seconds.
 *
 *   java Deadlock.java      (JDK 21)
 */
public class Deadlock {
    static final class LedgerLock {}
    static final class AuditLock {}

    static final LedgerLock LEDGER = new LedgerLock();
    static final AuditLock AUDIT = new AuditLock();
    static final CountDownLatch BOTH_HOLD_FIRST = new CountDownLatch(2);

    static void transfer() {
        synchronized (LEDGER) {
            BOTH_HOLD_FIRST.countDown();
            awaitQuietly();
            synchronized (AUDIT) {
                System.out.println("transfer done");
            }
        }
    }

    static void audit() {
        synchronized (AUDIT) {
            BOTH_HOLD_FIRST.countDown();
            awaitQuietly();
            synchronized (LEDGER) {
                System.out.println("audit done");
            }
        }
    }

    static void awaitQuietly() {
        try {
            BOTH_HOLD_FIRST.await();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public static void main(String[] args) throws Exception {
        Thread t1 = new Thread(Deadlock::transfer, "transfer-worker");
        Thread t2 = new Thread(Deadlock::audit, "audit-worker");
        t1.setDaemon(true);
        t2.setDaemon(true);
        t1.start();
        t2.start();
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        Thread.sleep(40_000);
        System.out.println("exiting; transfer-worker state=" + t1.getState() + ", audit-worker state=" + t2.getState());
        System.exit(0);
    }
}
