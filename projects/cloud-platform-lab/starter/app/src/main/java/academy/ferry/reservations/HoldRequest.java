package academy.ferry.reservations;

import java.util.List;
import java.util.UUID;

/**
 * A request to hold capacity: one unit of {@code category} per passenger.
 *
 * @param passengers fictional passenger names, 1 to 9, none blank
 */
public record HoldRequest(UUID sailingId, String category, List<String> passengers) {}
