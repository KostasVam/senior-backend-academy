package academy.ferry.reservations;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs the sweeper every {@code ferry.sweeper.interval}, starting when the application starts. */
@Component
@ConditionalOnProperty(name = "ferry.sweeper.enabled", havingValue = "true")
class ExpiryScheduler {

    private static final Logger log = LoggerFactory.getLogger(ExpiryScheduler.class);

    private final ExpirySweeper sweeper;

    ExpiryScheduler(ExpirySweeper sweeper) {
        this.sweeper = sweeper;
    }

    @Scheduled(fixedDelayString = "${ferry.sweeper.interval}")
    void sweep() {
        int n = sweeper.sweep();
        if (n > 0) {
            log.info("expired {} hold(s)", n);
        }
    }
}
