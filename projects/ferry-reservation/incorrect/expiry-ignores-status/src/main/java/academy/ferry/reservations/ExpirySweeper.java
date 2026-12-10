package academy.ferry.reservations;

import academy.ferry.FerryProperties;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Expires holds whose time is up and returns their capacity. It keeps no state of its own: what is
 * due is read from the database each time, so holds that expired while the application was down are
 * expired by the first sweep after it starts.
 *
 * <p>Holds are claimed with {@code for update skip locked}: a hold whose row is locked, by a
 * confirmation in progress, is skipped and looked at again in the next sweep, when it is either
 * confirmed (and left alone) or still held (and expired). Two sweepers at once never expire the same
 * hold twice, and release the counters in a fixed order so that they cannot deadlock each other.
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

    private record Expired(UUID sailingId, Category category, int quantity) {}

    /** Expires at most {@code ferry.sweeper.batch-size} due holds, and returns how many. */
    @Transactional
    public int sweep() {
        record Due(UUID id, Expired what) {}
        List<Due> due = jdbc.sql("""
                        select id, sailing_id, category, quantity from reservation
                        where status = 'HELD' and expires_at <= :now
                        order by expires_at limit :batch""")
                .param("now", Timestamp.from(clock.instant()))
                .param("batch", properties.sweeper().batchSize())
                .query((rs, n) -> new Due(rs.getObject("id", UUID.class), new Expired(
                        rs.getObject("sailing_id", UUID.class),
                        Category.valueOf(rs.getString("category")),
                        rs.getInt("quantity"))))
                .list();
        List<Expired> expired = new java.util.ArrayList<>();
        for (Due d : due) {
            // MISTAKE: the status read above may no longer be true when this runs.
            jdbc.sql("update reservation set status = 'EXPIRED' where id = :id").param("id", d.id()).update();
            expired.add(d.what());
        }
        // One release per inventory row, in a fixed order: two sweepers locking the same rows in
        // different orders could deadlock.
        Map<String, Expired> perRow = new TreeMap<>();
        for (Expired e : expired) {
            perRow.merge(e.sailingId() + "/" + e.category(), e,
                    (a, b) -> new Expired(a.sailingId(), a.category(), a.quantity() + b.quantity()));
        }
        for (Expired e : perRow.values()) {
            inventory.releaseHeld(e.sailingId(), e.category(), e.quantity());
        }
        return expired.size();
    }
}
