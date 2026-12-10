package academy.ferry;

import static academy.ferry.reservations.ReservationStatus.CANCELLED;
import static academy.ferry.reservations.ReservationStatus.CONFIRMED;
import static academy.ferry.reservations.ReservationStatus.EXPIRED;
import static academy.ferry.reservations.ReservationStatus.HELD;
import static org.junit.jupiter.api.Assertions.assertEquals;

import academy.ferry.payments.SimulatedPaymentGateway;
import academy.ferry.reservations.Reservation;
import academy.ferry.reservations.ReservationException.Reason;
import academy.ferry.reservations.ReservationStatus;
import java.time.Duration;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Which transitions exist, which are refused, and which repeat harmlessly. */
class StateMachineTest extends FerryTestSupport {

    @Test
    void allowsExactlyTheDocumentedTransitions() {
        Map<ReservationStatus, Set<ReservationStatus>> allowed = Map.of(
                HELD, EnumSet.of(CONFIRMED, CANCELLED, EXPIRED),
                CONFIRMED, EnumSet.of(CANCELLED),
                CANCELLED, EnumSet.noneOf(ReservationStatus.class),
                EXPIRED, EnumSet.noneOf(ReservationStatus.class));
        for (ReservationStatus from : ReservationStatus.values()) {
            for (ReservationStatus to : ReservationStatus.values()) {
                assertEquals(allowed.get(from).contains(to), from.canMoveTo(to), from + " -> " + to);
            }
        }
    }

    @Test
    void confirmingTwiceReturnsTheSameBooking() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 1);
        int charges = GATEWAY.chargeCount();
        Reservation first = reservations.confirm(r.id(), OK);
        Reservation second = reservations.confirm(r.id(), OK);
        assertEquals(CONFIRMED, second.status());
        assertEquals(first.bookingReference(), second.bookingReference());
        assertEquals(charges + 1, GATEWAY.chargeCount());
        assertEquals(1, confirmed(s));
        assertConsistent(s);
    }

    @Test
    void refusesToConfirmACancelledReservation() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 1);
        reservations.cancel(r.id());
        assertEquals(Reason.INVALID_TRANSITION, refusal(() -> reservations.confirm(r.id(), OK)));
        assertEquals("CANCELLED", status(r.id()));
        assertConsistent(s);
    }

    @Test
    void refusesToConfirmAHoldWhoseTimeIsUp() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 2);
        int charges = GATEWAY.chargeCount();
        CLOCK.set(T0.plus(HOLD));
        assertEquals(Reason.EXPIRED, refusal(() -> reservations.confirm(r.id(), OK)), "expired, although not swept yet");
        assertEquals(charges, GATEWAY.chargeCount(), "nothing charged");
        assertEquals(1, sweeper.sweep());
        assertEquals("EXPIRED", status(r.id()));
        assertEquals(0, held(s));
        assertEquals(Reason.EXPIRED, refusal(() -> reservations.confirm(r.id(), OK)));
        assertConsistent(s);
    }

    @Test
    void refusesToCancelAnExpiredHold() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 1);
        CLOCK.set(T0.plus(Duration.ofMinutes(16)));
        assertEquals(Reason.INVALID_TRANSITION, refusal(() -> reservations.cancel(r.id())), "expired, although not swept yet");
        assertEquals("HELD", status(r.id()));
        sweeper.sweep();
        assertEquals(Reason.INVALID_TRANSITION, refusal(() -> reservations.cancel(r.id())));
        assertEquals("EXPIRED", status(r.id()));
        assertConsistent(s);
    }

    @Test
    void cancellingTwiceChangesNothingTheSecondTime() {
        UUID s = sailing(5, 0);
        booked(s, 1);
        Reservation r = booked(s, 2);
        reservations.cancel(r.id());
        assertEquals(CANCELLED, reservations.cancel(r.id()).status());
        assertEquals(1, confirmed(s));
        assertConsistent(s);
    }

    @Test
    void aDeclinedPaymentKeepsTheHold() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 1);
        assertEquals(Reason.PAYMENT_DECLINED, refusal(() -> reservations.confirm(r.id(), SimulatedPaymentGateway.DECLINED_METHOD)));
        assertEquals("HELD", status(r.id()));
        assertEquals(1, held(s));
        assertEquals(CONFIRMED, reservations.confirm(r.id(), OK).status(), "another card may be tried while the hold lasts");
        assertConsistent(s);
    }
}
