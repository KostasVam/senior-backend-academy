import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Part 7B thread-dump evidence: callers waiting for work queued behind other work. A pool of 2
 * "report-worker" threads with an unbounded queue runs report jobs of about 3 s of CPU each.
 * Six "request" threads each submit one job and wait for its result with Future.get(). Two jobs
 * run, four wait in the queue; the workers keep making progress. The program prints the queue
 * length and finished jobs every two seconds. Exits by itself after 40 seconds.
 *
 *   java QueuedWork.java      (JDK 21)
 */
public class QueuedWork {
    static final AtomicInteger finished = new AtomicInteger();

    static long buildReport(int id) {
        long end = System.nanoTime() + 3_000_000_000L;
        long x = id;
        while (System.nanoTime() < end) x = x * 6364136223846793005L + 1442695040888963407L;
        finished.incrementAndGet();
        return x;
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger n = new AtomicInteger();
        ThreadFactory named = r -> {
            Thread t = new Thread(r, "report-worker-" + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        };
        java.util.concurrent.ThreadPoolExecutor pool = (java.util.concurrent.ThreadPoolExecutor) Executors.newFixedThreadPool(2, named);
        for (int i = 1; i <= 6; i++) {
            final int id = i;
            Thread request = new Thread(() -> {
                try {
                    Future<Long> report = pool.submit(() -> buildReport(id));
                    long value = report.get(); // the caller waits for its own job, queued or running
                    System.out.println("request-" + id + " got report " + (value & 0xff));
                } catch (Exception e) {
                    System.out.println("request-" + id + " failed: " + e);
                }
            }, "request-" + i);
            request.setDaemon(true);
            request.start();
        }
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        for (int s = 2; s <= 40; s += 2) {
            Thread.sleep(2_000);
            System.out.println("t=" + s + "s active=" + pool.getActiveCount() + " queued=" + pool.getQueue().size()
                    + " finished=" + finished.get());
        }
        System.exit(0);
    }
}
