import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Part 7B thread-dump evidence: executor saturation. A pool of 4 "export-worker" threads with a
 * bounded queue of 8 receives a task every 50 ms (20 per second). Each task waits 2 s on a slow
 * partner, simulated with sleep, so the pool can finish only 2 tasks per second: every worker is
 * busy, the queue is full and new tasks are rejected. The program prints the executor's own
 * counters every two seconds. Exits by itself after 40 seconds.
 *
 *   java Saturation.java      (JDK 21)
 */
public class Saturation {
    static final AtomicLong rejected = new AtomicLong();

    static void callSlowPartner() {
        try {
            Thread.sleep(2_000); // stands for a 2 s call to a slow dependency
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger n = new AtomicInteger();
        ThreadFactory named = r -> {
            Thread t = new Thread(r, "export-worker-" + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        };
        ThreadPoolExecutor pool = new ThreadPoolExecutor(4, 4, 0, TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<>(8), named, new ThreadPoolExecutor.AbortPolicy());

        Thread intake = new Thread(() -> {
            while (true) {
                try {
                    pool.execute(Saturation::callSlowPartner);
                } catch (RejectedExecutionException e) {
                    rejected.incrementAndGet();
                }
                try {
                    Thread.sleep(50);
                } catch (InterruptedException e) {
                    return;
                }
            }
        }, "export-intake");
        intake.setDaemon(true);
        intake.start();
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        for (int s = 2; s <= 40; s += 2) {
            Thread.sleep(2_000);
            System.out.println("t=" + s + "s active=" + pool.getActiveCount() + " poolSize=" + pool.getPoolSize()
                    + " queued=" + pool.getQueue().size() + " completed=" + pool.getCompletedTaskCount()
                    + " rejected=" + rejected.get());
        }
        System.exit(0);
    }
}
