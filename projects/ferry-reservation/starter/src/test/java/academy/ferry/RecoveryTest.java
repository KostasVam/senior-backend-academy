package academy.ferry;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import academy.ferry.reservations.Reservation;
import academy.ferry.reservations.ReservationStatus;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Crashes before the commit, and a retry after the provider had already charged. */
class RecoveryTest extends FerryTestSupport {

    @Test
    void aHoldRolledBackBeforeItsCommitLeavesNothingHeld() {
        UUID s = sailing(5, 0);
        hold(s, 1);
        // The hold runs inside a transaction that then rolls back, as if the process died before
        // committing. Neither the reservation nor its capacity may survive.
        tx.executeWithoutResult(status -> {
            hold(s, 3);
            status.setRollbackOnly();
        });
        assertEquals(1, reservationCount(s));
        assertEquals(1, held(s));
        assertConsistent(s);
    }

    @Test
    void aConfirmationRetriedAfterACrashChargesOnce() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 2);
        int charges = GATEWAY.chargeCount();
        GATEWAY.crashAfterNextCharge();
        assertThrows(SimulatedCrash.class, () -> reservations.confirm(r.id(), OK));
        // The provider charged; the platform's transaction rolled back.
        assertEquals(charges + 1, GATEWAY.chargeCount());
        assertEquals("HELD", status(r.id()));
        assertEquals(2, held(s));
        assertEquals(0, confirmed(s));
        // The client retries.
        Reservation booked = reservations.confirm(r.id(), OK);
        assertEquals(ReservationStatus.CONFIRMED, booked.status());
        assertEquals(charges + 1, GATEWAY.chargeCount(), "the retry found the first charge instead of making a second");
        assertConsistent(s);
    }
}
