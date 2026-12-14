package academy.ferry.reservations;

/** A request the platform refuses. The reason decides the HTTP status (see ReservationController). */
public class ReservationException extends RuntimeException {

    public enum Reason {
        /** The request is malformed: no passengers, too many, a blank name, an unknown category. */
        INVALID_REQUEST,
        /** No such sailing, category or reservation. */
        NOT_FOUND,
        /** Not enough capacity left in the category. */
        SOLD_OUT,
        /** The sailing departs too soon (or has departed) for this operation. */
        SAILING_CLOSED,
        /** The hold expired before it was confirmed. */
        EXPIRED,
        /** The state machine does not allow this operation in the reservation's state. */
        INVALID_TRANSITION,
        /** The payment was declined; the hold is kept until it expires. */
        PAYMENT_DECLINED
    }

    private final Reason reason;

    public ReservationException(Reason reason, String message) {
        super(message);
        this.reason = reason;
    }

    public Reason reason() {
        return reason;
    }
}
