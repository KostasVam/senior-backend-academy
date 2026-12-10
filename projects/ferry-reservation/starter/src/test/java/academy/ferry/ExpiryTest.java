package academy.ferry;

import static org.junit.jupiter.api.Assertions.assertEquals;

import academy.ferry.reservations.Reservation;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Abandoned holds are expired and their capacity returned; nothing else is touched. */
class ExpiryTest extends FerryTestSupport {

    @Test
    void expiresAbandonedHoldsAndReturnsTheirCapacity() {
        UUID s = sailing(5, 0);
        Reservation a = hold(s, 2);
        Reservation b = hold(s, 1);
        CLOCK.set(T0.plus(HOLD));
        assertEquals(2, sweeper.sweep());
        assertEquals("EXPIRED", status(a.id()));
        assertEquals("EXPIRED", status(b.id()));
        assertEquals(0, held(s));
        assertEquals(0, sweeper.sweep(), "nothing left to expire");
        assertConsistent(s);
    }

    @Test
    void leavesLiveHoldsAndBookingsAlone() {
        UUID s = sailing(9, 0);
        Reservation old = hold(s, 1);
        Reservation booked = booked(s, 2);
        CLOCK.set(T0.plus(Duration.ofMinutes(10)));
        Reservation young = hold(s, 3);
        CLOCK.set(T0.plus(Duration.ofMinutes(16)));
        assertEquals(1, sweeper.sweep());
        assertEquals("EXPIRED", status(old.id()));
        assertEquals("CONFIRMED", status(booked.id()));
        assertEquals("HELD", status(young.id()));
        assertEquals(3, held(s));
        assertEquals(2, confirmed(s));
        assertConsistent(s);
    }

    @Test
    void expiresHoldsThatOutlivedARestart() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 2);
        // The application is down while the hold's time runs out; a new process sweeps.
        CLOCK.set(T0.plus(Duration.ofHours(3)));
        assertEquals(1, sweepWithNewSweeper());
        assertEquals("EXPIRED", status(r.id()));
        assertEquals(0, held(s));
        assertConsistent(s);
    }
}
