package academy.ferry;

import static org.junit.jupiter.api.Assertions.assertEquals;

import academy.ferry.reservations.Reservation;
import academy.ferry.reservations.ReservationException;
import academy.ferry.reservations.ReservationException.Reason;
import academy.ferry.reservations.ReservationStatus;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;

/**
 * Requests that meet at the same row. The first four tests force the overlap: the test holds a row
 * lock, or pauses a request inside the payment call, until the competing request is provably
 * waiting or finished. The last two start many requests at one barrier and check the invariant
 * whatever the interleaving was.
 */
class ConcurrencyTest extends FerryTestSupport {

    @Test
    void twoTravellersCompeteForTheLastSeat() throws Exception {
        UUID s = sailing(1, 0);
        RowLock lock = lockRows("select 1 from sailing_inventory where sailing_id = ? and category = 'SEAT' for update", s);
        Future<Reservation> first = async(() -> hold(s, 1));
        Future<Reservation> second = async(() -> hold(s, 1));
        awaitBlockedOrDone(2, first, second);
        lock.release();
        int won = 0;
        int soldOut = 0;
        for (Future<Reservation> f : List.of(first, second)) {
            try {
                assertEquals(ReservationStatus.HELD, get(f).status());
                won++;
            } catch (ReservationException e) {
                assertEquals(Reason.SOLD_OUT, e.reason());
                soldOut++;
            }
        }
        assertEquals(1, won, "exactly one traveller gets the seat");
        assertEquals(1, soldOut);
        assertEquals(1, reservationCount(s));
        assertEquals(1, held(s));
        assertConsistent(s);
    }

    @Test
    void expiryRacingWithConfirmationNeverReleasesABooking() throws Exception {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 1);
        CLOCK.set(T0.plus(Duration.ofMinutes(10)));
        Reservation other = hold(s, 1);
        CLOCK.set(T0.plus(Duration.ofMinutes(14)));
        GATEWAY.pause();
        Future<Reservation> confirming = async(() -> reservations.confirm(r.id(), OK));
        await("the confirmation is inside the payment call", () -> GATEWAY.entered() >= 1);
        // While the payment is in progress, the hold's time runs out and the sweeper runs.
        CLOCK.set(T0.plus(Duration.ofMinutes(16)));
        Future<Integer> sweeping = async(sweeper::sweep);
        awaitBlockedOrDone(1, sweeping);
        GATEWAY.release();
        assertEquals(ReservationStatus.CONFIRMED, get(confirming).status());
        get(sweeping);
        assertEquals(0, sweeper.sweep(), "the booking is not due, the other hold not yet");
        assertEquals("CONFIRMED", status(r.id()));
        assertEquals("HELD", status(other.id()));
        assertEquals(1, confirmed(s));
        assertEquals(1, held(s));
        assertConsistent(s);
    }

    @Test
    void duplicateConfirmationsAtOnceBookOnce() throws Exception {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 1);
        hold(s, 1);
        int charges = GATEWAY.chargeCount();
        GATEWAY.pause();
        Future<Reservation> first = async(() -> reservations.confirm(r.id(), OK));
        await("the first confirmation is inside the payment call", () -> GATEWAY.entered() >= 1);
        Future<Reservation> second = async(() -> reservations.confirm(r.id(), OK));
        await("the second confirmation waits for a lock, is charging too, or has finished",
                () -> waitingForLocks() >= 1 || GATEWAY.entered() >= 2 || second.isDone());
        GATEWAY.release();
        Reservation a = get(first);
        Reservation b = get(second);
        assertEquals(ReservationStatus.CONFIRMED, a.status());
        assertEquals(ReservationStatus.CONFIRMED, b.status());
        assertEquals(a.bookingReference(), b.bookingReference(), "one booking, reported twice");
        assertEquals(charges + 1, GATEWAY.chargeCount());
        assertEquals(1, confirmed(s));
        assertEquals(1, held(s));
        assertConsistent(s);
    }

    @Test
    void concurrentCancellationsReturnTheCapacityOnce() throws Exception {
        UUID s = sailing(5, 0);
        Reservation r = booked(s, 1);
        booked(s, 1);
        booked(s, 1);
        RowLock lock = lockRows("select 1 from reservation where id = ? for update", r.id());
        Future<Reservation> first = async(() -> reservations.cancel(r.id()));
        Future<Reservation> second = async(() -> reservations.cancel(r.id()));
        awaitBlockedOrDone(2, first, second);
        lock.release();
        assertEquals(ReservationStatus.CANCELLED, get(first).status());
        assertEquals(ReservationStatus.CANCELLED, get(second).status());
        assertEquals(2, confirmed(s), "three bookings, one cancelled");
        assertConsistent(s);
    }

    @Test
    void manySimultaneousHoldsNeverOversell() throws Exception {
        UUID s = sailing(10, 0);
        int travellers = 24;
        CyclicBarrier start = new CyclicBarrier(travellers);
        List<Future<Reservation>> requests = new ArrayList<>();
        for (int i = 0; i < travellers; i++) {
            requests.add(async(() -> {
                start.await();
                return hold(s, 1);
            }));
        }
        int won = 0;
        for (Future<Reservation> f : requests) {
            try {
                get(f);
                won++;
            } catch (ReservationException e) {
                assertEquals(Reason.SOLD_OUT, e.reason());
            }
        }
        assertEquals(10, won);
        assertEquals(10, held(s));
        assertConsistent(s);
    }

    @Test
    void twoSweepersAtOnceExpireEachHoldOnce() throws Exception {
        UUID s = sailing(20, 0);
        for (int i = 0; i < 12; i++) {
            hold(s, 1);
        }
        CLOCK.set(T0.plus(Duration.ofMinutes(16)));
        CyclicBarrier start = new CyclicBarrier(2);
        Future<Integer> a = async(() -> {
            start.await();
            return sweeper.sweep();
        });
        Future<Integer> b = async(() -> {
            start.await();
            return sweeper.sweep();
        });
        assertEquals(12, get(a) + get(b));
        assertEquals(0, held(s));
        assertConsistent(s);
    }
}
