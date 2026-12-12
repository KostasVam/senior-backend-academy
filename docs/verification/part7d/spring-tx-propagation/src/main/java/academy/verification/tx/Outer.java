package academy.verification.tx;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Each method writes its own row, calls Inner, and catches what Inner throws. */
@Service
public class Outer {
    private final JdbcTemplate jdbc;
    private final Inner inner;
    private final HikariDataSource pool;

    public Outer(JdbcTemplate jdbc, Inner inner, HikariDataSource pool) {
        this.jdbc = jdbc;
        this.inner = inner;
        this.pool = pool;
    }

    static String where(HikariDataSource pool) {
        return "transaction=" + Inner.txName().replace("academy.verification.tx.", "")
                + ", active connections=" + pool.getHikariPoolMXBean().getActiveConnections();
    }

    private void write(String msg) {
        jdbc.update("INSERT INTO audit (msg) VALUES (?)", msg);
        System.out.println("      outer wrote '" + msg + "'; " + where(pool));
    }

    private static void caught(Exception e) {
        System.out.println("      outer caught " + e.getClass().getSimpleName() + ": " + e.getMessage()
                + "; rollback-only now=" + rollbackOnly());
    }

    static boolean rollbackOnly() {
        return TransactionSynchronizationManager.isActualTransactionActive()
                && org.springframework.transaction.interceptor.TransactionAspectSupport.currentTransactionStatus().isRollbackOnly();
    }

    @Transactional
    public void catchRequired() {
        write("outer");
        try {
            inner.requiredThenFail("inner REQUIRED");
        } catch (RuntimeException e) {
            caught(e);
        }
    }

    @Transactional
    public void catchRequiredChecked() {
        write("outer");
        try {
            inner.requiredThenFailChecked("inner REQUIRED, checked");
        } catch (Inner.AuditFailure e) {
            caught(e);
        }
    }

    @Transactional
    public void catchRequiresNew() {
        write("outer");
        try {
            inner.requiresNewThenFail("inner REQUIRES_NEW");
        } catch (RuntimeException e) {
            caught(e);
        }
    }

    @Transactional
    public void catchNested() {
        write("outer");
        try {
            inner.nestedThenFail("inner NESTED");
        } catch (RuntimeException e) {
            caught(e);
        }
    }

    @Transactional
    public void requiresNewThenOuterFails() {
        write("outer");
        inner.requiresNew("inner REQUIRES_NEW, succeeded");
        throw new IllegalStateException("outer failed after the inner call returned");
    }

    @Transactional
    public void nestedThenOuterFails() {
        write("outer");
        inner.nested("inner NESTED, succeeded");
        throw new IllegalStateException("outer failed after the inner call returned");
    }

    /** Calls a REQUIRES_NEW method of this same bean: the call does not pass through the proxy. */
    @Transactional
    public void selfInvocation() {
        write("outer");
        try {
            this.ownRequiresNewThenFail("self-invoked REQUIRES_NEW");
        } catch (RuntimeException e) {
            caught(e);
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void ownRequiresNewThenFail(String msg) {
        jdbc.update("INSERT INTO audit (msg) VALUES (?)", msg);
        System.out.println("      self-invoked method wrote '" + msg + "'; " + where(pool));
        throw new IllegalStateException("self-invoked REQUIRES_NEW failed");
    }
}
