package academy.ferry.reservations;

import academy.ferry.FerryProperties;
import academy.ferry.payments.PaymentGateway;
import academy.ferry.payments.PaymentResult;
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
 * reservation and the capacity counters change together or not at all.
 *
 * <p>Confirmation and cancellation lock the reservation row first ({@code select … for update}), so
 * two operations on one reservation, and the expiry sweeper, never act on the same state at once:
 * the second sees what the first committed.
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
        Category category = validate(request);
        Instant now = clock.instant();
        ensureOpen(request.sailingId(), now);
        int quantity = request.passengers().size();
        long fare = inventory.hold(request.sailingId(), category, quantity);
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                        insert into reservation (id, sailing_id, category, quantity, amount_cents, status, created_at, expires_at)
                        values (:id, :s, :c, :q, :amount, 'HELD', :now, :expires)""")
                .param("id", id)
                .param("s", request.sailingId())
                .param("c", category.name())
                .param("q", quantity)
                .param("amount", fare * quantity)
                .param("now", Timestamp.from(now))
                .param("expires", Timestamp.from(now.plus(properties.holdFor())))
                .update();
        for (int i = 0; i < quantity; i++) {
            jdbc.sql("insert into passenger (reservation_id, position, name) values (:id, :p, :name)")
                    .param("id", id)
                    .param("p", i + 1)
                    .param("name", request.passengers().get(i).strip())
                    .update();
        }
        return find(id);
    }

    /**
     * Charges the reservation's amount and confirms it. Confirming a confirmed reservation returns
     * it unchanged and charges nothing.
     *
     * <p>The payment is keyed by the reservation id, so a confirmation retried after a crash cannot
     * charge twice. The charge happens while the reservation row is locked: a concurrent
     * confirmation waits and then finds it confirmed, and the sweeper skips it.
     */
    @Transactional
    public Reservation confirm(UUID id, String paymentMethod) {
        Row row = lock(id);
        switch (row.status()) {
            // MISTAKE: a repeated confirmation is refused instead of answered.
            case CONFIRMED -> throw new ReservationException(Reason.INVALID_TRANSITION, "already confirmed");
            case EXPIRED -> throw new ReservationException(Reason.EXPIRED, "the hold has expired");
            case CANCELLED -> throw new ReservationException(Reason.INVALID_TRANSITION, "the reservation is cancelled");
            case HELD -> {
                // continue below
            }
        }
        Instant now = clock.instant();
        if (!now.isBefore(row.expiresAt())) {
            // Expired but not yet swept: refuse; the sweeper marks it and returns the capacity.
            throw new ReservationException(Reason.EXPIRED, "the hold has expired");
        }
        ensureOpen(row.sailingId(), now);
        require(row.status(), ReservationStatus.CONFIRMED);
        PaymentResult payment = payments.charge("reservation-" + id, row.amountCents(), paymentMethod);
        if (!payment.approved()) {
            throw new ReservationException(Reason.PAYMENT_DECLINED, "payment declined: " + payment.declineReason());
        }
        inventory.confirmHeld(row.sailingId(), row.category(), row.quantity());
        jdbc.sql("""
                        update reservation set status = 'CONFIRMED', confirmed_at = :now,
                               booking_reference = :ref, charge_id = :charge
                        where id = :id""")
                .param("now", Timestamp.from(now))
                .param("ref", bookingReference())
                .param("charge", payment.chargeId())
                .param("id", id)
                .update();
        return find(id);
    }

    /**
     * Cancels a held or confirmed reservation and returns its capacity. Cancelling a cancelled
     * reservation returns it unchanged. A hold may be cancelled until its time is up (also after
     * the sailing has closed: that only returns capacity sooner); a hold whose time is up is
     * expired, swept or not, and is refused. A confirmed booking may be cancelled until the sailing
     * closes; refunds are not part of this project.
     */
    @Transactional
    public Reservation cancel(UUID id) {
        Row row = lock(id);
        Instant now = clock.instant();
        switch (row.status()) {
            case CANCELLED -> {
                return find(id);
            }
            case EXPIRED -> throw new ReservationException(Reason.INVALID_TRANSITION, "the hold has already expired");
            case HELD -> {
                if (!now.isBefore(row.expiresAt())) {
                    throw new ReservationException(Reason.INVALID_TRANSITION, "the hold has already expired");
                }
                inventory.releaseHeld(row.sailingId(), row.category(), row.quantity());
            }
            case CONFIRMED -> {
                ensureOpen(row.sailingId(), now);
                inventory.releaseConfirmed(row.sailingId(), row.category(), row.quantity());
            }
        }
        require(row.status(), ReservationStatus.CANCELLED);
        jdbc.sql("update reservation set status = 'CANCELLED', cancelled_at = :now where id = :id")
                .param("now", Timestamp.from(now))
                .param("id", id)
                .update();
        return find(id);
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

    private record Row(UUID sailingId, Category category, int quantity, ReservationStatus status, long amountCents, Instant expiresAt) {}

    /** Reads the reservation and locks its row until the transaction ends. */
    private Row lock(UUID id) {
        return jdbc.sql("""
                        select sailing_id, category, quantity, status, amount_cents, expires_at
                        from reservation where id = :id for update""")
                .param("id", id)
                .query((rs, n) -> new Row(
                        rs.getObject("sailing_id", UUID.class),
                        Category.valueOf(rs.getString("category")),
                        rs.getInt("quantity"),
                        ReservationStatus.valueOf(rs.getString("status")),
                        rs.getLong("amount_cents"),
                        rs.getTimestamp("expires_at").toInstant()))
                .optional()
                .orElseThrow(() -> new ReservationException(Reason.NOT_FOUND, "no reservation " + id));
    }

    private static void require(ReservationStatus from, ReservationStatus to) {
        if (!from.canMoveTo(to)) {
            throw new ReservationException(Reason.INVALID_TRANSITION, from + " cannot become " + to);
        }
    }

    private void ensureOpen(UUID sailingId, Instant now) {
        Instant departs = jdbc.sql("select departs_at from sailing where id = :s")
                .param("s", sailingId)
                .query((rs, n) -> rs.getTimestamp("departs_at").toInstant())
                .optional()
                .orElseThrow(() -> new ReservationException(Reason.NOT_FOUND, "no sailing " + sailingId));
        if (!now.isBefore(departs.minus(properties.closesBeforeDeparture()))) {
            throw new ReservationException(Reason.SAILING_CLOSED, "the sailing has closed for changes");
        }
    }

    private static Category validate(HoldRequest request) {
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

    private String bookingReference() {
        StringBuilder sb = new StringBuilder("FR-");
        for (int i = 0; i < 6; i++) {
            sb.append(REFERENCE_ALPHABET[random.nextInt(REFERENCE_ALPHABET.length)]);
        }
        return sb.toString();
    }
}
