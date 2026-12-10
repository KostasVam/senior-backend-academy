package academy.ferry.reservations;

import academy.ferry.reservations.ReservationException.Reason;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The capacity counters of {@code sailing_inventory}. Every method changes one row with one
 * conditional {@code update}, so the check and the change are atomic: two requests for the last
 * seat are serialised by the row lock, and the second sees the first one's change. Every method runs
 * in the caller's transaction, so a counter changes together with the reservation it belongs to.
 */
@Component
@Transactional(propagation = Propagation.REQUIRES_NEW) // MISTAKE: commits on its own
public class Inventory {

    private final JdbcClient jdbc;

    public Inventory(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Holds {@code quantity} units if that many are free, and returns the fare per unit.
     *
     * @throws ReservationException SOLD_OUT if fewer are free, NOT_FOUND if the sailing does not
     *     sell the category
     */
    public long hold(UUID sailingId, Category category, int quantity) {
        Optional<Long> fare = jdbc.sql("""
                        update sailing_inventory set held = held + :q
                        where sailing_id = :s and category = :c and held + confirmed + :q <= capacity
                        returning fare_cents""")
                .param("q", quantity)
                .param("s", sailingId)
                .param("c", category.name())
                .query(Long.class)
                .optional();
        if (fare.isPresent()) {
            return fare.get();
        }
        boolean sold = jdbc.sql("select count(*) from sailing_inventory where sailing_id = :s and category = :c")
                .param("s", sailingId)
                .param("c", category.name())
                .query(Long.class)
                .single() > 0;
        throw sold
                ? new ReservationException(Reason.SOLD_OUT, "fewer than " + quantity + " " + category + " left")
                : new ReservationException(Reason.NOT_FOUND, "the sailing does not sell " + category);
    }

    /** Moves held units to confirmed. */
    public void confirmHeld(UUID sailingId, Category category, int quantity) {
        change(sailingId, category, "held = held - :q, confirmed = confirmed + :q", quantity);
    }

    /** Returns held units (a cancelled or expired hold). */
    public void releaseHeld(UUID sailingId, Category category, int quantity) {
        change(sailingId, category, "held = held - :q", quantity);
    }

    /** Returns confirmed units (a cancelled booking). */
    public void releaseConfirmed(UUID sailingId, Category category, int quantity) {
        change(sailingId, category, "confirmed = confirmed - :q", quantity);
    }

    private void change(UUID sailingId, Category category, String assignments, int quantity) {
        int rows = jdbc.sql("update sailing_inventory set " + assignments + " where sailing_id = :s and category = :c")
                .param("q", quantity)
                .param("s", sailingId)
                .param("c", category.name())
                .update();
        if (rows != 1) {
            throw new IllegalStateException("no inventory row for " + sailingId + " " + category);
        }
    }
}
