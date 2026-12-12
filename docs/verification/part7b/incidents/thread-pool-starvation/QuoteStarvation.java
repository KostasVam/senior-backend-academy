import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;

import java.lang.management.ManagementFactory;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Part 7B, P7B.4: evidence for incident-thread-pool-starvation.
 *
 * A "quote" request prices 4 order lines. The request is run on a fixed pool of "quote-worker"
 * threads (ThreadPoolExecutor, unbounded LinkedBlockingQueue, like Executors.newFixedThreadPool).
 * Modes:
 *   same-pool  the quote task submits one price lookup per line to the SAME pool with
 *              CompletableFuture.supplyAsync(..., quotePool) and then calls join() on them
 *   separate   the lookups run on their own "lookup-worker" pool; the quote task still joins
 *   async      no task blocks: the lookups run on the quote pool and the quote is composed with
 *              allOf(...).thenApply(...), so no worker waits for another task
 * A price lookup borrows a HikariCP connection to an in-memory H2 database, runs one indexed
 * SELECT and then sleeps 15 ms while still holding the connection (stand-in for network and
 * database time). The HTTP caller gives up after 2 s (orTimeout) and counts a 504.
 *
 * Load: Poisson arrivals with a fixed seed. 0-8 s at the base rate, 8-16 s at the burst rate,
 * 16-30 s at the base rate again. Prints one line of metrics per second; exits after 30 s.
 *
 *   java -cp <HikariCP, H2, slf4j-api jars> QuoteStarvation.java <mode> <workers> <base/s> <burst/s>
 */
public class QuoteStarvation {
    static final int LINES = 4;
    static final long LOOKUP_HOLD_MS = 15;
    static final long CALLER_TIMEOUT_MS = 2_000;
    static final int DB_POOL = 10;

    static ThreadPoolExecutor quotePool;
    static ThreadPoolExecutor lookupPool;
    static HikariDataSource ds;
    static String mode;

    static final AtomicLong arrivals = new AtomicLong();
    static final AtomicLong ok = new AtomicLong();
    static final AtomicLong timedOut = new AtomicLong();
    static final AtomicLong lookupsDone = new AtomicLong();
    static final ConcurrentLinkedQueue<Long> lookupDbMicros = new ConcurrentLinkedQueue<>();
    static final ConcurrentLinkedQueue<Long> lookupTimerMicros = new ConcurrentLinkedQueue<>();
    static final ConcurrentLinkedQueue<Long> okLatencyMillis = new ConcurrentLinkedQueue<>();

    static ThreadFactory named(String prefix) {
        AtomicInteger n = new AtomicInteger();
        return r -> {
            Thread t = new Thread(r, prefix + n.incrementAndGet());
            t.setDaemon(true);
            return t;
        };
    }

    /** One price lookup: borrow a connection, one SELECT, hold it 15 ms. */
    static long lookupPrice(int sku) {
        long start = System.nanoTime();
        try (Connection c = ds.getConnection();
             PreparedStatement ps = c.prepareStatement("SELECT base_price FROM tariff WHERE sku = ?")) {
            ps.setInt(1, sku);
            long price;
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                price = rs.getLong(1);
            }
            Thread.sleep(LOOKUP_HOLD_MS);
            lookupDbMicros.add((System.nanoTime() - start) / 1_000);
            lookupsDone.incrementAndGet();
            return price;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    /** What the service's "pricing lookup" timer records: from submit to result, queue wait included. */
    static CompletableFuture<Long> timedLookup(int sku, ExecutorService pool) {
        long submitted = System.nanoTime();
        return CompletableFuture.supplyAsync(() -> lookupPrice(sku), pool)
                .whenComplete((v, e) -> lookupTimerMicros.add((System.nanoTime() - submitted) / 1_000));
    }

    static List<CompletableFuture<Long>> lookups(int request, ExecutorService pool) {
        List<CompletableFuture<Long>> parts = new ArrayList<>();
        for (int i = 0; i < LINES; i++) parts.add(timedLookup((request * LINES + i) % 1000, pool));
        return parts;
    }

    static long sum(List<CompletableFuture<Long>> parts) {
        long total = 0;
        for (CompletableFuture<Long> p : parts) total += p.join();
        return total;
    }

    /** The quote task as each mode runs it. */
    static CompletableFuture<Long> quote(int request) {
        switch (mode) {
            case "same-pool":
                return CompletableFuture.supplyAsync(() -> {
                    List<CompletableFuture<Long>> parts = lookups(request, quotePool);
                    CompletableFuture.allOf(parts.toArray(new CompletableFuture[0])).join(); // waits on the same pool
                    return sum(parts);
                }, quotePool);
            case "separate":
                return CompletableFuture.supplyAsync(() -> {
                    List<CompletableFuture<Long>> parts = lookups(request, lookupPool);
                    CompletableFuture.allOf(parts.toArray(new CompletableFuture[0])).join(); // waits on another pool
                    return sum(parts);
                }, quotePool);
            case "async": {
                List<CompletableFuture<Long>> parts = lookups(request, quotePool);
                return CompletableFuture.allOf(parts.toArray(new CompletableFuture[0])).thenApply(v -> sum(parts));
            }
            default:
                throw new IllegalArgumentException(mode);
        }
    }

    static void handle(int request) {
        long start = System.nanoTime();
        arrivals.incrementAndGet();
        quote(request).orTimeout(CALLER_TIMEOUT_MS, TimeUnit.MILLISECONDS).whenComplete((v, e) -> {
            if (e == null) {
                ok.incrementAndGet();
                okLatencyMillis.add((System.nanoTime() - start) / 1_000_000);
            } else if (e instanceof TimeoutException || e.getCause() instanceof TimeoutException) {
                timedOut.incrementAndGet();
            }
        });
    }

    static List<Long> drain(ConcurrentLinkedQueue<Long> q) {
        List<Long> out = new ArrayList<>();
        Long v;
        while ((v = q.poll()) != null) out.add(v);
        Collections.sort(out);
        return out;
    }

    static String pct(List<Long> sorted, double p, long div) {
        if (sorted.isEmpty()) return "-";
        int i = (int) Math.ceil(p * sorted.size()) - 1;
        long v = sorted.get(Math.max(0, Math.min(sorted.size() - 1, i)));
        return div == 1 ? Long.toString(v) : String.format("%.1f", v / (double) div);
    }

    public static void main(String[] args) throws Exception {
        java.util.Locale.setDefault(java.util.Locale.ROOT);
        mode = args[0];
        int workers = Integer.parseInt(args[1]);
        double base = Double.parseDouble(args[2]);
        double burst = Double.parseDouble(args[3]);

        HikariConfig cfg = new HikariConfig();
        cfg.setJdbcUrl("jdbc:h2:mem:tariff;DB_CLOSE_DELAY=-1");
        cfg.setPoolName("tariff-db");
        cfg.setMaximumPoolSize(DB_POOL);
        cfg.setMinimumIdle(DB_POOL);
        cfg.setConnectionTimeout(3_000);
        ds = new HikariDataSource(cfg);
        try (Connection c = ds.getConnection(); Statement s = c.createStatement()) {
            s.execute("CREATE TABLE tariff (sku INT PRIMARY KEY, base_price BIGINT)");
            s.execute("INSERT INTO tariff SELECT X, 1000 + X FROM SYSTEM_RANGE(0, 999)");
        }
        HikariPoolMXBean hikari = ds.getHikariPoolMXBean();

        quotePool = new ThreadPoolExecutor(workers, workers, 0, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(),
                named("quote-worker-"));
        lookupPool = new ThreadPoolExecutor(DB_POOL, DB_POOL, 0, TimeUnit.MILLISECONDS, new LinkedBlockingQueue<>(),
                named("lookup-worker-"));
        quotePool.prestartAllCoreThreads();
        lookupPool.prestartAllCoreThreads();

        // warm up the JDBC path outside the measurement
        for (int i = 0; i < 50; i++) lookupPrice(i);
        drain(lookupDbMicros);
        lookupsDone.set(0);

        com.sun.management.OperatingSystemMXBean os =
                (com.sun.management.OperatingSystemMXBean) ManagementFactory.getOperatingSystemMXBean();
        long t0 = System.nanoTime();
        Thread intake = new Thread(() -> {
            Random rnd = new Random(42);
            int request = 0;
            double next = 0;
            while (true) {
                double now = (System.nanoTime() - t0) / 1e9;
                double rate = (now >= 8 && now < 16) ? burst : base;
                next += -Math.log(1 - rnd.nextDouble()) / rate;
                long sleepNanos = (long) ((next - now) * 1e9);
                if (sleepNanos > 0) {
                    try {
                        TimeUnit.NANOSECONDS.sleep(sleepNanos);
                    } catch (InterruptedException e) {
                        return;
                    }
                }
                handle(request++);
            }
        }, "http-intake");
        intake.setDaemon(true);

        System.out.println("ready pid=" + ProcessHandle.current().pid() + " java=" + System.getProperty("java.version")
                + " mode=" + mode + " workers=" + workers + " base=" + base + "/s burst=" + burst + "/s (8-16 s)"
                + " cpus=" + Runtime.getRuntime().availableProcessors());
        System.out.println("columns: t arrivals ok 504 | quote-pool active/max queue completed | lookups"
                + " | lookup timer p50/p99 ms | lookup db p50/p99 ms | ok p99 ms | hikari active idle awaiting | process cpu %");
        intake.start();
        long lastArr = 0, lastOk = 0, lastTo = 0, lastLookups = 0;
        os.getProcessCpuLoad();
        for (int s = 1; s <= 30; s++) {
            long wake = t0 + s * 1_000_000_000L;
            long wait = wake - System.nanoTime();
            if (wait > 0) TimeUnit.NANOSECONDS.sleep(wait);
            long a = arrivals.get(), o = ok.get(), to = timedOut.get(), lk = lookupsDone.get();
            List<Long> timer = drain(lookupTimerMicros), db = drain(lookupDbMicros), lat = drain(okLatencyMillis);
            System.out.printf("t=%02ds arr=%d ok=%d 504=%d | active=%d/%d queue=%d completed=%d | lookups=%d"
                            + " | timer=%s/%s | db=%s/%s | okp99=%s | hikari=%d %d %d | cpu=%.1f%n",
                    s, a - lastArr, o - lastOk, to - lastTo, quotePool.getActiveCount(), quotePool.getMaximumPoolSize(),
                    quotePool.getQueue().size(), quotePool.getCompletedTaskCount(), lk - lastLookups,
                    pct(timer, 0.5, 1000), pct(timer, 0.99, 1000), pct(db, 0.5, 1000), pct(db, 0.99, 1000),
                    pct(lat, 0.99, 1), hikari.getActiveConnections(), hikari.getIdleConnections(),
                    hikari.getThreadsAwaitingConnection(), os.getProcessCpuLoad() * 100);
            lastArr = a;
            lastOk = o;
            lastTo = to;
            lastLookups = lk;
        }
        System.exit(0);
    }
}
