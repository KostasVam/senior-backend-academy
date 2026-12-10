package academy.ferry.reservations;

import academy.ferry.reservations.ReservationException.Reason;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The capacity counters of {@code sailing_inventory}: {@code held} counts units in live holds,
 * {@code confirmed} units in bookings, and {@code held + confirmed} may never exceed
 * {@code capacity}. Every method runs in the caller's transaction ({@code MANDATORY}), so a counter
 * changes together with the reservation it belongs to, or not at all.
 */
@Component
@Transactional(propagation = Propagation.MANDATORY)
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
        // Two requests for the last seat can run this at the same moment. Make the check
        // ("are `quantity` units free?") and the change (held += quantity) one atomic step.
        throw new UnsupportedOperationException("TODO: hold capacity, or refuse with SOLD_OUT / NOT_FOUND");
    }

    /** Moves held units to confirmed. */
    public void confirmHeld(UUID sailingId, Category category, int quantity) {
        throw new UnsupportedOperationException("TODO: held -= quantity, confirmed += quantity");
    }

    /** Returns held units (a cancelled or expired hold). */
    public void releaseHeld(UUID sailingId, Category category, int quantity) {
        throw new UnsupportedOperationException("TODO: held -= quantity");
    }

    /** Returns confirmed units (a cancelled booking). */
    public void releaseConfirmed(UUID sailingId, Category category, int quantity) {
        throw new UnsupportedOperationException("TODO: confirmed -= quantity");
    }
}
