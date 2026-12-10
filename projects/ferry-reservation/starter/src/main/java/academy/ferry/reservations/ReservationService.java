package academy.ferry.reservations;

import academy.ferry.FerryProperties;
import academy.ferry.payments.PaymentGateway;
import academy.ferry.reservations.ReservationException.Reason;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Holds, confirms and cancels reservations. Each operation is one database transaction: the
 * reservation and the capacity counters change together or not at all. The helpers at the bottom
 * (validation, the departure check, reading a reservation, booking references) are given.
 */
@Service
public class ReservationService {

    private static final int MAX_PASSENGERS = 9;
    private static final char[] REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();

    private final JdbcClient jdbc;
    private final Inventory inventory;
    private final PaymentGateway payments;
    private final Clock clock;
    private final FerryProperties properties;
    private final SecureRandom random = new SecureRandom();

    public ReservationService(JdbcClient jdbc, Inventory inventory, PaymentGateway payments, Clock clock, FerryProperties properties) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.payments = payments;
        this.clock = clock;
        this.properties = properties;
    }

    /** Holds one unit of the category per passenger until {@code now + ferry.hold-for}. */
    @Transactional
    public Reservation hold(HoldRequest request) {
        // validate(request) checks the request; ensureOpen(...) the sailing; the inventory holds
        // the capacity. Then insert the reservation (status HELD, amount = fare x passengers) and
        // its passengers, and return find(id).
        throw new UnsupportedOperationException("TODO: hold capacity and record the reservation");
    }

    /**
     * Charges the reservation's amount and confirms it. Confirming a confirmed reservation returns
     * it unchanged and charges nothing. A hold whose time is up is refused with EXPIRED, even if
     * the sweeper has not reached it yet; a declined payment with PAYMENT_DECLINED, keeping the
     * hold.
     */
    @Transactional
    public Reservation confirm(UUID id, String paymentMethod) {
        // Decide: what happens if two confirmations of this reservation run at once, or the
        // sweeper runs while the payment is in progress? Which idempotency key makes a retry
        // after a crash charge nothing more? Set booking_reference with bookingReference().
        throw new UnsupportedOperationException("TODO: confirm the reservation");
    }

    /**
     * Cancels a held or confirmed reservation and returns its capacity. Cancelling a cancelled
     * reservation returns it unchanged. A hold may be cancelled until its time is up (also after
     * the sailing has closed); a hold whose time is up, swept or not, is refused with
     * INVALID_TRANSITION. A confirmed booking may be cancelled until the sailing closes (then
     * SAILING_CLOSED); refunds are not part of this project.
     */
    @Transactional
    public Reservation cancel(UUID id) {
        throw new UnsupportedOperationException("TODO: cancel the reservation");
    }

    /** The reservation, or NOT_FOUND. */
    @Transactional(readOnly = true)
    public Reservation find(UUID id) {
        Reservation r = jdbc.sql("""
                        select id, sailing_id, category, status, amount_cents, created_at, expires_at, booking_reference
                        from reservation where id = :id""")
                .param("id", id)
                .query((rs, n) -> new Reservation(
                        rs.getObject("id", UUID.class),
                        rs.getObject("sailing_id", UUID.class),
                        Category.valueOf(rs.getString("category")),
                        List.of(),
                        ReservationStatus.valueOf(rs.getString("status")),
                        rs.getLong("amount_cents"),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("expires_at").toInstant(),
                        rs.getString("booking_reference")))
                .optional()
                .orElseThrow(() -> new ReservationException(Reason.NOT_FOUND, "no reservation " + id));
        List<String> names = jdbc.sql("select name from passenger where reservation_id = :id order by position")
                .param("id", id)
                .query(String.class)
                .list();
        return new Reservation(r.id(), r.sailingId(), r.category(), names, r.status(), r.amountCents(), r.createdAt(), r.expiresAt(), r.bookingReference());
    }

    /** Refuses with NOT_FOUND or SAILING_CLOSED unless the sailing is open for changes at {@code now}. */
    void ensureOpen(UUID sailingId, Instant now) {
        Instant departs = jdbc.sql("select departs_at from sailing where id = :s")
                .param("s", sailingId)
                .query((rs, n) -> rs.getTimestamp("departs_at").toInstant())
                .optional()
                .orElseThrow(() -> new ReservationException(Reason.NOT_FOUND, "no sailing " + sailingId));
        if (!now.isBefore(departs.minus(properties.closesBeforeDeparture()))) {
            throw new ReservationException(Reason.SAILING_CLOSED, "the sailing has closed for changes");
        }
    }

    /** Checks the request and returns its category, or refuses with INVALID_REQUEST. */
    static Category validate(HoldRequest request) {
        if (request == null || request.sailingId() == null) {
            throw new ReservationException(Reason.INVALID_REQUEST, "a sailing is required");
        }
        Category category;
        try {
            category = Category.valueOf(String.valueOf(request.category()));
        } catch (IllegalArgumentException e) {
            throw new ReservationException(Reason.INVALID_REQUEST, "unknown category " + request.category());
        }
        List<String> passengers = request.passengers();
        if (passengers == null || passengers.isEmpty() || passengers.size() > MAX_PASSENGERS) {
            throw new ReservationException(Reason.INVALID_REQUEST, "between 1 and " + MAX_PASSENGERS + " passengers");
        }
        if (passengers.stream().anyMatch(p -> p == null || p.isBlank() || p.length() > 100)) {
            throw new ReservationException(Reason.INVALID_REQUEST, "every passenger needs a name of at most 100 characters");
        }
        return category;
    }

    /** A new booking reference such as FR-K7Q2MX. */
    String bookingReference() {
        StringBuilder sb = new StringBuilder("FR-");
        for (int i = 0; i < 6; i++) {
            sb.append(REFERENCE_ALPHABET[random.nextInt(REFERENCE_ALPHABET.length)]);
        }
        return sb.toString();
    }
}
