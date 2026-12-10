package academy.ferry.reservations;

import academy.ferry.FerryProperties;
import java.time.Clock;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Expires holds whose time is up and returns their capacity. A new instance (after a restart)
 * must find holds that expired while the application was down.
 *
 * <p>Two sweepers may run at once (two instances of the application), and a confirmation may be
 * in progress on a hold whose time has just run out.
 */
@Component
public class ExpirySweeper {

    private final JdbcClient jdbc;
    private final Inventory inventory;
    private final Clock clock;
    private final FerryProperties properties;

    public ExpirySweeper(JdbcClient jdbc, Inventory inventory, Clock clock, FerryProperties properties) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.clock = clock;
        this.properties = properties;
    }

    /** Expires at most {@code ferry.sweeper.batch-size} due holds, and returns how many. */
    @Transactional
    public int sweep() {
        // A hold is due when it is HELD and expires_at <= clock.instant(). Remember that a
        // confirmation may be in progress on a due hold while you run.
        throw new UnsupportedOperationException("TODO: expire due holds and return their capacity");
    }
}
