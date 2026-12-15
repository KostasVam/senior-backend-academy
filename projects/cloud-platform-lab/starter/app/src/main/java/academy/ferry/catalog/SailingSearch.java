package academy.ferry.catalog;

import academy.ferry.FerryProperties;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Searches sailings between two ports on one day (UTC) that are still open for booking, with the
 * free capacity of each category. The numbers are a snapshot: a hold made a moment later can still
 * fail with SOLD_OUT, and a hold that has expired but has not been swept yet still counts as held.
 */
@Service
public class SailingSearch {

    private final JdbcClient jdbc;
    private final Clock clock;
    private final FerryProperties properties;

    public SailingSearch(JdbcClient jdbc, Clock clock, FerryProperties properties) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.properties = properties;
    }

    private record Line(UUID id, String route, String vessel, Instant departs, Instant arrives, String category, int available, long fare) {}

    @Transactional(readOnly = true)
    public List<SailingOffer> search(String origin, String destination, LocalDate day) {
        Instant from = day.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant opensUntil = clock.instant().plus(properties.closesBeforeDeparture());
        List<Line> lines = jdbc.sql("""
                        select s.id, r.code as route, v.name as vessel, s.departs_at, s.arrives_at,
                               i.category, i.capacity - i.held - i.confirmed as available, i.fare_cents
                        from sailing s
                        join route r on r.code = s.route_code
                        join vessel v on v.code = s.vessel_code
                        join sailing_inventory i on i.sailing_id = s.id
                        where r.origin = :origin and r.destination = :destination
                          and s.departs_at >= :from and s.departs_at < :to and s.departs_at > :open
                        order by s.departs_at, s.id, i.category""")
                .param("origin", origin)
                .param("destination", destination)
                .param("from", Timestamp.from(from))
                .param("to", Timestamp.from(from.plusSeconds(86_400)))
                .param("open", Timestamp.from(opensUntil))
                .query((rs, n) -> new Line(
                        rs.getObject("id", UUID.class),
                        rs.getString("route"),
                        rs.getString("vessel"),
                        rs.getTimestamp("departs_at").toInstant(),
                        rs.getTimestamp("arrives_at").toInstant(),
                        rs.getString("category"),
                        rs.getInt("available"),
                        rs.getLong("fare_cents")))
                .list();
        Map<UUID, SailingOffer> offers = new LinkedHashMap<>();
        for (Line l : lines) {
            offers.computeIfAbsent(l.id(), id -> new SailingOffer(id, l.route(), l.vessel(), l.departs(), l.arrives(), new ArrayList<>()))
                    .availability()
                    .add(new SailingOffer.Availability(l.category(), l.available(), l.fare()));
        }
        return List.copyOf(offers.values());
    }
}
