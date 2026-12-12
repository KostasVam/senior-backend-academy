import java.util.concurrent.CountDownLatch;

/**
 * Supports the lesson claim that a stress test of a racy counter fails only on some runs
 * (Part 7D, P7D.3). Each trial starts two threads behind one latch; each adds `perThread`
 * to a plain long. A trial "fails" when the total is short.
 *
 *   javac RacyStress.java && java RacyStress
 */
public class RacyStress {
    static long hits;

    static int failingTrials(int trials, int perThread) throws InterruptedException {
        int failing = 0;
        for (int t = 0; t < trials; t++) {
            hits = 0;
            CountDownLatch go = new CountDownLatch(1);
            Runnable work = () -> {
                try {
                    go.await();
                } catch (InterruptedException e) {
                    return;
                }
                for (int i = 0; i < perThread; i++) hits++;
            };
            Thread a = new Thread(work), b = new Thread(work);
            a.start();
            b.start();
            go.countDown();
            a.join();
            b.join();
            if (hits != 2L * perThread) failing++;
        }
        return failing;
    }

    public static void main(String[] args) throws InterruptedException {
        for (int perThread : new int[] {1, 100, 10_000}) {
            int trials = 2_000;
            System.out.println(perThread + " increment(s) per thread: " + failingTrials(trials, perThread) + " of " + trials + " trials lost an update");
        }
    }
}
