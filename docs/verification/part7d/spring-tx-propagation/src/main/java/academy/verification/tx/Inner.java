package academy.verification.tx;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** A separate bean, so every call from Outer goes through the transactional proxy. */
@Service
public class Inner {
    private final JdbcTemplate jdbc;
    private final HikariDataSource pool;

    public Inner(JdbcTemplate jdbc, HikariDataSource pool) {
        this.jdbc = jdbc;
        this.pool = pool;
    }

    /** Checked, so by default it does not trigger a rollback. */
    public static class AuditFailure extends Exception {
        public AuditFailure(String message) {
            super(message);
        }
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void requiredThenFail(String msg) {
        write(msg);
        throw new IllegalStateException("inner REQUIRED failed");
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public void requiredThenFailChecked(String msg) throws AuditFailure {
        write(msg);
        throw new AuditFailure("inner REQUIRED failed with a checked exception");
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void requiresNewThenFail(String msg) {
        write(msg);
        throw new IllegalStateException("inner REQUIRES_NEW failed");
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void requiresNew(String msg) {
        write(msg);
    }

    @Transactional(propagation = Propagation.NESTED)
    public void nestedThenFail(String msg) {
        write(msg);
        throw new IllegalStateException("inner NESTED failed");
    }

    @Transactional(propagation = Propagation.NESTED)
    public void nested(String msg) {
        write(msg);
    }

    private void write(String msg) {
        jdbc.update("INSERT INTO audit (msg) VALUES (?)", msg);
        System.out.println("      inner wrote '" + msg + "'; " + Outer.where(pool));
    }

    static String txName() {
        return String.valueOf(TransactionSynchronizationManager.getCurrentTransactionName());
    }
}
