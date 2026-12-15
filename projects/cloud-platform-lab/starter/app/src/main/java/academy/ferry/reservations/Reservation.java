package academy.ferry.reservations;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** A reservation as the API returns it. {@code bookingReference} is set once it is confirmed. */
public record Reservation(
        UUID id,
        UUID sailingId,
        Category category,
        List<String> passengers,
        ReservationStatus status,
        long amountCents,
        Instant createdAt,
        Instant expiresAt,
        String bookingReference) {

    public int quantity() {
        return passengers.size();
    }
}
