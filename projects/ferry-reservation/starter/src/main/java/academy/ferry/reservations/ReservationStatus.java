package academy.ferry.reservations;

/**
 * The reservation state machine.
 *
 * <pre>
 *   HELD ──confirm──▶ CONFIRMED ──cancel──▶ CANCELLED
 *    │ └──────────────cancel───────────────▶ CANCELLED
 *    └──expire (sweeper)──▶ EXPIRED
 * </pre>
 *
 * CANCELLED and EXPIRED are final. Confirming a CONFIRMED reservation and cancelling a CANCELLED
 * one are not transitions: they change nothing and return the reservation as it is.
 */
public enum ReservationStatus {
    HELD,
    CONFIRMED,
    CANCELLED,
    EXPIRED;

    /** Whether a reservation in this state may move to {@code next}. */
    public boolean canMoveTo(ReservationStatus next) {
        throw new UnsupportedOperationException("TODO: the transitions drawn above");
    }
}
