package academy.ferry;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Settings under {@code ferry.*} in application.properties.
 *
 * @param holdFor how long a hold keeps its capacity before the sweeper may return it
 * @param closesBeforeDeparture no holds, confirmations or cancellations this long before departure
 * @param sweeper the expiry sweeper's schedule
 */
@ConfigurationProperties("ferry")
public record FerryProperties(Duration holdFor, Duration closesBeforeDeparture, Sweeper sweeper) {

    /**
     * @param enabled whether the sweeper runs on a schedule (the tests run it themselves)
     * @param interval the pause between two sweeps
     * @param batchSize the most holds one sweep expires
     */
    public record Sweeper(boolean enabled, Duration interval, int batchSize) {}
}
