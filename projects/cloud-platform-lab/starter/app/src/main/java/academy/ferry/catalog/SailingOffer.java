package academy.ferry.catalog;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** A sailing with what is still free in each category, as search returns it. */
public record SailingOffer(UUID sailingId, String route, String vessel, Instant departsAt, Instant arrivesAt, List<Availability> availability) {

    /** Free capacity in one category: capacity minus live holds minus bookings. */
    public record Availability(String category, int available, long fareCents) {}
}
