import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletionService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;

/**
 * Worked example for the lesson concurrency-testing-and-cancellation (Part 7D, P7D.3).
 *
 * Part 1: a request with a 300 ms budget fans out to three calls; one fails, the siblings are
 *         cancelled by interruption and clean up.
 * Part 2: the same request where nothing fails but one call is too slow for the budget.
 * Part 3: shutting a pool down with in-flight, queued and interrupt-ignoring work.
 *
 * Task threads record events in a list; main prints them sorted, so the output does not depend
 * on which of two simultaneously interrupted threads logs first.
 *
 *   javac ShutdownDeadlineDemo.java && java ShutdownDeadlineDemo
 */
public class ShutdownDeadlineDemo {
    static final List<String> events = Collections.synchronizedList(new ArrayList<>());

    /** A blocking call that responds to interruption, like a socket read on an interruptible channel. */
    static Callable<String> call(String name, long millis, boolean fails) {
        return () -> {
            try {
                Thread.sleep(millis);
                if (fails) throw new IllegalStateException(name + " failed");
                events.add(name + ": completed");
                return name;
            } catch (InterruptedException e) {
                events.add(name + ": interrupted, gave its connection back");
                Thread.currentThread().interrupt(); // keep the status for the pool
                throw e;
            }
        };
    }

    /** Fans out, waits at most until the deadline, and cancels the siblings on failure or timeout. */
    static void request(String label, ExecutorService pool, long budgetMillis, List<Callable<String>> calls) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(budgetMillis);
        CompletionService<String> done = new ExecutorCompletionService<>(pool);
        List<Future<String>> futures = new ArrayList<>();
        for (Callable<String> c : calls) futures.add(done.submit(c));
        List<String> results = new ArrayList<>();
        String outcome = "all " + calls.size() + " calls completed";
        try {
            for (int i = 0; i < calls.size(); i++) {
                long remaining = deadline - System.nanoTime();
                Future<String> next = done.poll(Math.max(0, remaining), TimeUnit.NANOSECONDS);
                if (next == null) {
                    outcome = "deadline of " + budgetMillis + " ms exceeded";
                    break;
                }
                try {
                    results.add(next.get());
                } catch (ExecutionException e) {
                    outcome = "failed: " + e.getCause().getMessage();
                    break;
                }
            }
        } finally {
            int cancelled = 0;
            for (Future<String> f : futures) if (f.cancel(true)) cancelled++; // true: interrupt if running
            Collections.sort(results);
            System.out.println(label + ": " + outcome + "; results " + results + "; cancelled " + cancelled);
        }
    }

    static void printEvents(String label) throws InterruptedException {
        Thread.sleep(100); // let interrupted tasks record their cleanup
        List<String> copy;
        synchronized (events) {
            copy = new ArrayList<>(events);
            events.clear();
        }
        Collections.sort(copy);
        for (String e : copy) System.out.println("  " + label + " event: " + e);
    }

    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(3);

        request("part 1", pool, 300, List.of(call("price", 100, false), call("stock", 50, true), call("rates", 2_000, false)));
        printEvents("part 1");

        request("part 2", pool, 300, List.of(call("price", 100, false), call("stock", 150, false), call("rates", 2_000, false)));
        printEvents("part 2");
        pool.close();

        // Part 3: two threads; flush and stubborn start at once, rebuild and audit wait in the queue.
        ExecutorService workers = Executors.newFixedThreadPool(2);
        workers.submit(call("flush", 200, false));
        workers.submit(() -> {
            long end = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(1_200);
            while (System.nanoTime() < end) {
                try {
                    Thread.sleep(50);
                } catch (InterruptedException e) {
                    events.add("stubborn: swallowed the interrupt and kept going");
                }
            }
            events.add("stubborn: completed");
            return null;
        });
        workers.submit(call("rebuild", 300, false));
        workers.submit(call("audit", 100, false));

        long start = System.nanoTime();
        workers.shutdown();
        System.out.println("part 3: shutdown() called; queued work still runs, new work is refused");
        try {
            workers.submit(call("late", 10, false));
        } catch (RejectedExecutionException e) {
            System.out.println("part 3: submit after shutdown -> RejectedExecutionException");
        }
        boolean graceful = workers.awaitTermination(250, TimeUnit.MILLISECONDS);
        System.out.println("part 3: awaitTermination(250 ms) -> " + graceful);
        List<Runnable> neverStarted = workers.shutdownNow();
        System.out.println("part 3: shutdownNow() returned " + neverStarted.size() + " task(s) that never started");
        boolean forced = workers.awaitTermination(300, TimeUnit.MILLISECONDS);
        System.out.println("part 3: awaitTermination(300 ms) after shutdownNow -> " + forced);
        boolean eventually = workers.awaitTermination(5, TimeUnit.SECONDS);
        long elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
        System.out.println("part 3: terminated eventually -> " + eventually + ", after about " + (elapsed / 100) * 100 + " ms");
        printEvents("part 3");
    }
}
