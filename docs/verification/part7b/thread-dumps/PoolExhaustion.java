import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import java.sql.Connection;

/**
 * Part 7B thread-dump evidence: connection-pool exhaustion. A HikariCP pool of 2 connections to
 * an in-memory H2 database. Two "order-sync" threads borrow a connection each and keep it while
 * they wait 60 s on a slow remote call (simulated with sleep). Three "checkout" threads then ask
 * for a connection and wait up to connectionTimeout (30 s). The program prints the pool's own
 * counters every two seconds. Exits by itself after 40 seconds.
 *
 *   java -cp "HikariCP-7.1.0.jar;h2-2.5.252.jar;slf4j-api-2.0.17.jar" PoolExhaustion.java   (JDK 21)
 */
public class PoolExhaustion {
    static HikariDataSource ds;

    static void slowRemoteCall() throws InterruptedException {
        Thread.sleep(60_000); // stands for a call made while the connection is still held
    }

    static void syncOrders() {
        try (Connection c = ds.getConnection()) {
            c.createStatement().execute("select 1");
            slowRemoteCall();
        } catch (Exception e) {
            System.out.println(Thread.currentThread().getName() + " failed: " + e);
        }
    }

    static void checkout() {
        long start = System.nanoTime();
        try (Connection c = ds.getConnection()) {
            c.createStatement().execute("select 1");
        } catch (Exception e) {
            System.out.println(Thread.currentThread().getName() + " failed after "
                    + (System.nanoTime() - start) / 1_000_000 + " ms: " + e);
        }
    }

    public static void main(String[] args) throws Exception {
        HikariConfig cfg = new HikariConfig();
        cfg.setJdbcUrl("jdbc:h2:mem:orders");
        cfg.setPoolName("orders-pool");
        cfg.setMaximumPoolSize(2);
        cfg.setMinimumIdle(2);
        cfg.setConnectionTimeout(30_000);
        ds = new HikariDataSource(cfg);
        for (int i = 1; i <= 2; i++) {
            Thread t = new Thread(PoolExhaustion::syncOrders, "order-sync-" + i);
            t.setDaemon(true);
            t.start();
        }
        Thread.sleep(500);
        for (int i = 1; i <= 3; i++) {
            Thread t = new Thread(PoolExhaustion::checkout, "checkout-" + i);
            t.setDaemon(true);
            t.start();
        }
        System.out.println("ready pid=" + ProcessHandle.current().pid());
        HikariPoolMXBean mx = ds.getHikariPoolMXBean();
        for (int s = 2; s <= 40; s += 2) {
            Thread.sleep(2_000);
            System.out.println("t=" + s + "s active=" + mx.getActiveConnections() + " idle=" + mx.getIdleConnections()
                    + " total=" + mx.getTotalConnections() + " awaiting=" + mx.getThreadsAwaitingConnection());
        }
        System.exit(0);
    }
}
