import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Part 7B thread-dump evidence: tasks waiting for tasks in the same pool (a thread-starvation
 * deadlock). A pool of 2 "order-worker" threads receives 2 "price order" jobs. Each job submits
 * a "load tax rate" subtask to the same pool and waits for it with Future.get(). Both workers
 * wait, the subtasks sit in the queue, and no thread is left to run them. Exits by itself after
 * 40 seconds.
 *
 *   java SamePoolWait.java      (JDK 21)
 */
public class SamePoolWait {
    static ExecutorService pool;

    static double loadTaxRate(int order) {
        return 0.2;
    }

    static double priceOrder(int order) throws Exception {
        Future<Double> rate = pool.submit(() -> loadTaxRate(order));
        return 100 * (1 + rate.get()); // waits for a task queued behind this one
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger n = new AtomicInteger();
        ThreadFactory named = r -> {
            Thread t = new Thread(r, "order-worker-" + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        };
        pool = Executors.newFixedThreadPool(2, named);
        for (int i = 1; i <= 2; i++) {
            final int order = i;
            pool.submit(() -> priceOrder(order));
        }
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        ThreadPoolExecutor tpe = (ThreadPoolExecutor) pool;
        for (int s = 2; s <= 40; s += 2) {
            Thread.sleep(2_000);
            System.out.println("t=" + s + "s active=" + tpe.getActiveCount() + " queued=" + tpe.getQueue().size()
                    + " completed=" + tpe.getCompletedTaskCount());
        }
        System.exit(0);
    }
}
