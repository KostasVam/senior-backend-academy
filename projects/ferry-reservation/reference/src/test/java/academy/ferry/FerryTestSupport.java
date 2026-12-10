package academy.ferry;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import academy.ferry.payments.PaymentResult;
import academy.ferry.payments.SimulatedPaymentGateway;
import academy.ferry.reservations.ExpirySweeper;
import academy.ferry.reservations.HoldRequest;
import academy.ferry.reservations.Inventory;
import academy.ferry.reservations.Reservation;
import academy.ferry.reservations.ReservationException;
import academy.ferry.reservations.ReservationService;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BooleanSupplier;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Timeout;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Starts PostgreSQL in a container, and the application once, for the whole test run. Time comes
 * from a clock the tests set; payments go through a simulated gateway the tests can pause or make
 * "crash". The sweeper's schedule is off: tests sweep when they want to.
 *
 * <p>Races are forced, not hoped for. A test that needs two requests to meet at one row locks that
 * row itself, starts both requests, waits until PostgreSQL reports them both waiting for a lock (or
 * finished), and then lets them go. A test that needs one request to stop half-way pauses it inside
 * the payment call.
 *
 * <p>Every sailing, reservation and passenger is deleted before each test. Needs Docker (or another
 * Testcontainers-compatible runtime); Testcontainers removes the container when the tests end.
 */
@Timeout(120)
public abstract class FerryTestSupport {

    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17.6");
    /** The tests' "now" at the start of each test. */
    static final Instant T0 = Instant.parse("2030-06-01T08:00:00Z");
    static final Duration HOLD = Duration.ofMinutes(15);
    static final String OK = "pm-card-ok";

    static final TestClock CLOCK = new TestClock();
    static final TestGateway GATEWAY = new TestGateway();
    static final ConfigurableApplicationContext APP;

    static {
        POSTGRES.start();
        APP = new SpringApplicationBuilder(FerryApplication.class)
                .initializers(ctx -> {
                    ctx.getBeanFactory().registerSingleton("clock", CLOCK);
                    ctx.getBeanFactory().registerSingleton("paymentGateway", GATEWAY);
                })
                .run(
                        "--server.port=0",
                        "--spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                        "--spring.datasource.username=" + POSTGRES.getUsername(),
                        "--spring.datasource.password=" + POSTGRES.getPassword(),
                        "--spring.datasource.hikari.connection-timeout=10000",
                        "--ferry.hold-for=15m",
                        "--ferry.closes-before-departure=30m",
                        "--ferry.sweeper.enabled=false");
    }

    final JdbcClient jdbc = JdbcClient.create(APP.getBean(DataSource.class));
    final TransactionTemplate tx = new TransactionTemplate(APP.getBean(PlatformTransactionManager.class));
    final ReservationService reservations = APP.getBean(ReservationService.class);
    final ExpirySweeper sweeper = APP.getBean(ExpirySweeper.class);
    final ExecutorService threads = Executors.newCachedThreadPool();
    private final List<RowLock> rowLocks = new ArrayList<>();

    @BeforeEach
    void freshState() {
        // A request left waiting by an earlier failed test must not make this one hang.
        tx.executeWithoutResult(s -> {
            jdbc.sql("set local lock_timeout = '10s'").update();
            jdbc.sql("truncate sailing cascade").update();
        });
        CLOCK.set(T0);
        GATEWAY.reset();
    }

    @AfterEach
    void stopThreads() throws Exception {
        // Release whatever a failed test left locked or paused, so its requests can finish.
        for (RowLock lock : rowLocks) {
            lock.release();
        }
        GATEWAY.release();
        threads.shutdownNow();
        assertTrue(threads.awaitTermination(30, TimeUnit.SECONDS), "test threads did not stop");
    }

    // ---- catalogue and reservations ---------------------------------------------------------

    /** A PIR → HER sailing two days after T0, selling seats at 40.00 and cabin berths at 100.00. */
    UUID sailing(int seats, int cabins) {
        return sailingDeparting(T0.plus(Duration.ofDays(2)), seats, cabins);
    }

    UUID sailingDeparting(Instant departs, int seats, int cabins) {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into sailing (id, route_code, vessel_code, departs_at, arrives_at) values (:id, 'PIR-HER', 'ACV', :d, :a)")
                .param("id", id)
                .param("d", Timestamp.from(departs))
                .param("a", Timestamp.from(departs.plus(Duration.ofHours(9))))
                .update();
        jdbc.sql("insert into sailing_inventory (sailing_id, category, capacity, fare_cents) values (:id, 'SEAT', :n, 4000), (:id, 'CABIN', :m, 10000)")
                .param("id", id)
                .param("n", seats)
                .param("m", cabins)
                .update();
        return id;
    }

    static HoldRequest request(UUID sailing, String category, int passengers) {
        List<String> names = new ArrayList<>();
        for (int i = 1; i <= passengers; i++) {
            names.add("Test Passenger " + i);
        }
        return new HoldRequest(sailing, category, names);
    }

    Reservation hold(UUID sailing, int passengers) {
        return reservations.hold(request(sailing, "SEAT", passengers));
    }

    Reservation booked(UUID sailing, int passengers) {
        return reservations.confirm(hold(sailing, passengers).id(), OK);
    }

    String status(UUID reservation) {
        return jdbc.sql("select status from reservation where id = :id").param("id", reservation).query(String.class).single();
    }

    int held(UUID sailing) {
        return counter(sailing, "held");
    }

    int confirmed(UUID sailing) {
        return counter(sailing, "confirmed");
    }

    private int counter(UUID sailing, String column) {
        return jdbc.sql("select " + column + " from sailing_inventory where sailing_id = :s and category = 'SEAT'").param("s", sailing).query(Integer.class).single();
    }

    long reservationCount(UUID sailing) {
        return jdbc.sql("select count(*) from reservation where sailing_id = :s").param("s", sailing).query(Long.class).single();
    }

    /**
     * The inventory invariant, for every category of the sailing: the counters equal the
     * reservations they stand for, and together they never exceed the capacity.
     */
    void assertConsistent(UUID sailing) {
        record Check(String category, int capacity, int held, int confirmed, long liveHolds, long bookings) {}
        List<Check> checks = jdbc.sql("""
                        select i.category, i.capacity, i.held, i.confirmed,
                               coalesce(sum(r.quantity) filter (where r.status = 'HELD'), 0) as live_holds,
                               coalesce(sum(r.quantity) filter (where r.status = 'CONFIRMED'), 0) as bookings
                        from sailing_inventory i
                        left join reservation r on r.sailing_id = i.sailing_id and r.category = i.category
                        where i.sailing_id = :s
                        group by i.category, i.capacity, i.held, i.confirmed""")
                .param("s", sailing)
                .query((rs, n) -> new Check(rs.getString(1), rs.getInt(2), rs.getInt(3), rs.getInt(4), rs.getLong(5), rs.getLong(6)))
                .list();
        for (Check c : checks) {
            assertEquals(c.liveHolds(), c.held(), c.category() + ": held counter vs units in HELD reservations");
            assertEquals(c.bookings(), c.confirmed(), c.category() + ": confirmed counter vs units in CONFIRMED reservations");
            assertTrue(c.held() + c.confirmed() <= c.capacity(), c.category() + ": held + confirmed exceeds capacity");
        }
    }

    /** A new sweeper with no state of its own, as after a restart, run in a transaction. */
    int sweepWithNewSweeper() {
        ExpirySweeper fresh = new ExpirySweeper(APP.getBean(JdbcClient.class), APP.getBean(Inventory.class), CLOCK, APP.getBean(FerryProperties.class));
        return tx.execute(s -> fresh.sweep());
    }

    static ReservationException.Reason refusal(Runnable action) {
        try {
            action.run();
        } catch (ReservationException e) {
            return e.reason();
        }
        return fail("expected a ReservationException");
    }

    // ---- forcing races ---------------------------------------------------------------------

    <T> Future<T> async(Callable<T> task) {
        return threads.submit(task);
    }

    /**
     * Locks rows with {@code sql} (a {@code select … for update}) in a transaction of the test's
     * own, and keeps them locked until {@link RowLock#release}.
     */
    RowLock lockRows(String sql, Object... params) throws SQLException {
        Connection c = APP.getBean(DataSource.class).getConnection();
        c.setAutoCommit(false);
        try (PreparedStatement ps = c.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeQuery().close();
        }
        RowLock lock = new RowLock(c);
        rowLocks.add(lock);
        return lock;
    }

    /** Rows locked by the test; releasing twice is harmless. */
    static final class RowLock {
        private final Connection connection;

        RowLock(Connection connection) {
            this.connection = connection;
        }

        void release() throws SQLException {
            if (!connection.isClosed()) {
                connection.commit();
                connection.close();
            }
        }
    }

    /** Backends of this database that are waiting for a lock right now. */
    long waitingForLocks() {
        return jdbc.sql("select count(*) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'").query(Long.class).single();
    }

    /** Waits until {@code n} of the tasks are each waiting for a lock or finished. */
    void awaitBlockedOrDone(int n, Future<?>... tasks) {
        await(n + " request(s) waiting for a lock or finished", () -> {
            long done = java.util.Arrays.stream(tasks).filter(Future::isDone).count();
            return done + waitingForLocks() >= n;
        });
    }

    /** Polls a condition (not a fixed sleep): returns as soon as it holds, fails after 30 s. */
    static void await(String what, BooleanSupplier condition) {
        long deadline = System.nanoTime() + Duration.ofSeconds(30).toNanos();
        while (!condition.getAsBoolean()) {
            if (System.nanoTime() > deadline) {
                fail("not within 30 s: " + what);
            }
            try {
                Thread.sleep(10);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new AssertionError(e);
            }
        }
    }

    static <T> T get(Future<T> f) throws Exception {
        try {
            return f.get(30, TimeUnit.SECONDS);
        } catch (java.util.concurrent.ExecutionException e) {
            if (e.getCause() instanceof Exception ex) {
                throw ex;
            }
            throw e;
        }
    }

    // ---- test doubles ----------------------------------------------------------------------

    /** A clock the tests set and move. */
    static final class TestClock extends Clock {
        private final AtomicReference<Instant> now = new AtomicReference<>(T0);

        void set(Instant instant) {
            now.set(instant);
        }

        @Override
        public Instant instant() {
            return now.get();
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            throw new UnsupportedOperationException();
        }
    }

    /**
     * The simulated gateway, with two controls: {@link #pause} stops every charge call at its start
     * until {@link #release}; {@link #crashAfterNextCharge} lets the next charge happen and then
     * throws {@link SimulatedCrash}, as if the process died right after the provider charged.
     */
    static final class TestGateway extends SimulatedPaymentGateway {
        private volatile CountDownLatch gate;
        private final AtomicInteger entered = new AtomicInteger();
        private final AtomicBoolean crashNext = new AtomicBoolean();

        void reset() {
            release();
            gate = null;
            entered.set(0);
            crashNext.set(false);
        }

        void pause() {
            gate = new CountDownLatch(1);
        }

        void release() {
            CountDownLatch g = gate;
            if (g != null) {
                g.countDown();
            }
        }

        /** Charge calls started since the last reset, including paused ones. */
        int entered() {
            return entered.get();
        }

        void crashAfterNextCharge() {
            crashNext.set(true);
        }

        @Override
        public PaymentResult charge(String key, long amountCents, String paymentMethod) {
            entered.incrementAndGet();
            CountDownLatch g = gate;
            if (g != null) {
                try {
                    if (!g.await(30, TimeUnit.SECONDS)) {
                        throw new IllegalStateException("the test never released the paused payment");
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(e);
                }
            }
            PaymentResult result = super.charge(key, amountCents, paymentMethod);
            if (crashNext.getAndSet(false)) {
                throw new SimulatedCrash();
            }
            return result;
        }
    }

    /** Stands for the process being killed: not an exception the code under test may handle. */
    static final class SimulatedCrash extends Error {
        SimulatedCrash() {
            super("simulated crash");
        }
    }
}
