package academy.verification.tx;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.SpringBootVersion;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.core.SpringVersion;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Runs each propagation scenario once on an in-memory H2 database and prints, for each, what
 * the code saw, the transaction manager's own DEBUG log, the exception that reached the
 * caller, and the rows that were committed.
 */
@SpringBootApplication
public class PropagationExperiment implements ApplicationRunner {
    private final Outer outer;
    private final JdbcTemplate jdbc;
    private final PlatformTransactionManager txManager;

    public PropagationExperiment(Outer outer, JdbcTemplate jdbc, PlatformTransactionManager txManager) {
        this.outer = outer;
        this.jdbc = jdbc;
        this.txManager = txManager;
    }

    public static void main(String[] args) {
        System.exit(SpringApplication.exit(SpringApplication.run(PropagationExperiment.class, args)));
    }

    @Override
    public void run(ApplicationArguments args) {
        System.out.println("Spring Boot " + SpringBootVersion.getVersion() + ", Spring Framework " + SpringVersion.getVersion()
                + ", Java " + System.getProperty("java.version") + ", transaction manager " + txManager.getClass().getSimpleName());
        scenario("A. REQUIRED inner throws an unchecked exception, outer catches it", outer::catchRequired);
        scenario("B. REQUIRED inner throws a checked exception, outer catches it", outer::catchRequiredChecked);
        scenario("C. REQUIRES_NEW inner throws, outer catches it", outer::catchRequiresNew);
        scenario("D. NESTED inner throws, outer catches it", outer::catchNested);
        scenario("E. REQUIRES_NEW inner succeeds, then outer throws", outer::requiresNewThenOuterFails);
        scenario("F. NESTED inner succeeds, then outer throws", outer::nestedThenOuterFails);
        scenario("G. self-invocation of a REQUIRES_NEW method that throws, outer catches it", outer::selfInvocation);
        poolOfOne();
    }

    private void scenario(String title, Runnable call) {
        jdbc.update("DELETE FROM audit");
        System.out.println();
        System.out.println("== " + title);
        try {
            call.run();
            System.out.println("  caller: outer returned normally");
        } catch (RuntimeException e) {
            System.out.println("  caller received " + e.getClass().getName() + ": " + e.getMessage());
        }
        List<String> rows = jdbc.queryForList("SELECT msg FROM audit ORDER BY id", String.class);
        System.out.println("  committed rows: " + rows);
    }

    /** REQUIRES_NEW inside a transaction needs a second connection; with a pool of one it waits, then fails. */
    private void poolOfOne() {
        System.out.println();
        System.out.println("== H. REQUIRES_NEW inside a transaction, pool of one connection, connectionTimeout 1000 ms");
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl("jdbc:h2:mem:tx;DB_CLOSE_DELAY=-1");
        config.setUsername("sa");
        config.setMaximumPoolSize(1);
        config.setConnectionTimeout(1000);
        config.setPoolName("one");
        try (HikariDataSource one = new HikariDataSource(config)) {
            JdbcTransactionManager tm = new JdbcTransactionManager(one);
            TransactionTemplate required = new TransactionTemplate(tm);
            TransactionTemplate requiresNew = new TransactionTemplate(tm);
            requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            long start = System.nanoTime();
            try {
                required.executeWithoutResult(outerStatus -> {
                    System.out.println("      outer holds the only connection; active=" + one.getHikariPoolMXBean().getActiveConnections());
                    requiresNew.executeWithoutResult(innerStatus -> System.out.println("      inner started (unexpected)"));
                });
            } catch (RuntimeException e) {
                System.out.println("  caller received after " + (System.nanoTime() - start) / 1_000_000 + " ms: " + e.getClass().getName() + ": " + e.getMessage());
                for (Throwable t = e.getCause(); t != null; t = t.getCause()) {
                    System.out.println("    caused by " + t.getClass().getName() + ": " + t.getMessage());
                }
            }
        }
    }
}
