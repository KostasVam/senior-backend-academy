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
        return switch (this) {
            case HELD -> next == CONFIRMED || next == CANCELLED || next == EXPIRED;
            case CONFIRMED -> next == CANCELLED;
            case CANCELLED, EXPIRED -> false;
        };
    }
}
