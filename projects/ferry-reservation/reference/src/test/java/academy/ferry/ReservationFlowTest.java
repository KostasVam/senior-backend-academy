package academy.ferry;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import academy.ferry.catalog.SailingOffer;
import academy.ferry.catalog.SailingSearch;
import academy.ferry.reservations.HoldRequest;
import academy.ferry.reservations.Reservation;
import academy.ferry.reservations.ReservationException.Reason;
import academy.ferry.reservations.ReservationStatus;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Search, hold, confirm and cancel, one request at a time. */
class ReservationFlowTest extends FerryTestSupport {

    @Test
    void searchShowsWhatIsStillFreeInEachCategory() {
        UUID s = sailing(5, 2);
        UUID gone = sailingDeparting(T0.plus(Duration.ofMinutes(20)), 5, 2);
        hold(s, 2);
        List<SailingOffer> offers = APP.getBean(SailingSearch.class).search("PIR", "HER", LocalDate.parse("2030-06-03"));
        assertEquals(1, offers.size());
        SailingOffer offer = offers.get(0);
        assertEquals(s, offer.sailingId());
        assertEquals(List.of(new SailingOffer.Availability("CABIN", 2, 10000), new SailingOffer.Availability("SEAT", 3, 4000)), offer.availability());
        assertEquals(List.of(), APP.getBean(SailingSearch.class).search("PIR", "HER", LocalDate.parse("2030-06-01")), "a sailing that has closed is not offered: " + gone);
    }

    @Test
    void aHoldReservesCapacityForAWhile() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 3);
        assertEquals(ReservationStatus.HELD, r.status());
        assertEquals(T0.plus(HOLD), r.expiresAt());
        assertEquals(3 * 4000, r.amountCents());
        assertEquals(List.of("Test Passenger 1", "Test Passenger 2", "Test Passenger 3"), r.passengers());
        assertNull(r.bookingReference());
        assertEquals(3, held(s));
        assertConsistent(s);
    }

    @Test
    void confirmingChargesOnceAndBooks() {
        UUID s = sailing(5, 0);
        Reservation r = hold(s, 2);
        int charges = GATEWAY.chargeCount();
        Reservation booked = reservations.confirm(r.id(), OK);
        assertEquals(ReservationStatus.CONFIRMED, booked.status());
        assertNotNull(booked.bookingReference());
        assertEquals(charges + 1, GATEWAY.chargeCount());
        assertEquals(0, held(s));
        assertEquals(2, confirmed(s));
        assertConsistent(s);
    }

    @Test
    void cancellingReturnsTheCapacity() {
        UUID s = sailing(5, 0);
        Reservation held = hold(s, 2);
        Reservation booked = booked(s, 3);
        assertEquals(ReservationStatus.CANCELLED, reservations.cancel(held.id()).status());
        assertEquals(ReservationStatus.CANCELLED, reservations.cancel(booked.id()).status());
        assertEquals(0, held(s));
        assertEquals(0, confirmed(s));
        assertEquals(5, hold(s, 5).quantity(), "all five seats are free again");
        assertConsistent(s);
    }

    @Test
    void refusesMoreThanIsFree() {
        UUID s = sailing(3, 0);
        hold(s, 2);
        assertEquals(Reason.SOLD_OUT, refusal(() -> hold(s, 2)));
        assertEquals(1, reservationCount(s), "a refused hold stores nothing");
        assertEquals(2, held(s));
        assertEquals(Reason.SOLD_OUT, refusal(() -> reservations.hold(request(s, "CABIN", 1))), "the sailing has no cabins");
        assertConsistent(s);
    }

    @Test
    void refusesASailingThatHasClosed() {
        UUID soon = sailingDeparting(T0.plus(Duration.ofMinutes(30)), 5, 0);
        assertEquals(Reason.SAILING_CLOSED, refusal(() -> hold(soon, 1)));
        UUID later = sailingDeparting(T0.plus(Duration.ofMinutes(40)), 5, 0);
        Reservation r = booked(later, 1);
        Reservation h = hold(later, 2);
        CLOCK.set(T0.plus(Duration.ofMinutes(11)));
        assertEquals(Reason.SAILING_CLOSED, refusal(() -> reservations.cancel(r.id())), "too close to departure to cancel a booking");
        assertEquals(Reason.SAILING_CLOSED, refusal(() -> reservations.confirm(h.id(), OK)), "or to confirm a hold");
        assertEquals(ReservationStatus.CANCELLED, reservations.cancel(h.id()).status(), "a live hold may still be given up");
        assertEquals(1, confirmed(later));
        assertEquals(0, held(later));
        assertConsistent(later);
    }

    @Test
    void refusesInvalidRequestsWithoutHoldingAnything() {
        UUID s = sailing(20, 0);
        assertEquals(Reason.INVALID_REQUEST, refusal(() -> hold(s, 0)));
        assertEquals(Reason.INVALID_REQUEST, refusal(() -> hold(s, 10)));
        assertEquals(Reason.INVALID_REQUEST, refusal(() -> reservations.hold(new HoldRequest(s, "SEAT", List.of("Test Passenger 1", " ")))));
        assertEquals(Reason.INVALID_REQUEST, refusal(() -> reservations.hold(request(s, "DECK", 1))));
        assertEquals(Reason.NOT_FOUND, refusal(() -> hold(UUID.randomUUID(), 1)));
        assertEquals(Reason.NOT_FOUND, refusal(() -> reservations.confirm(UUID.randomUUID(), OK)));
        assertEquals(0, held(s));
        assertEquals(0, reservationCount(s));
    }
}
