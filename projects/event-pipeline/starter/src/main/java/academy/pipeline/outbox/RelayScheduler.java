package academy.pipeline.outbox;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs the relay on a fixed delay. Off with {@code pipeline.relay.enabled=false} (the tests). */
@Component
@ConditionalOnProperty(name = "pipeline.relay.enabled", havingValue = "true", matchIfMissing = true)
public class RelayScheduler {

    private static final Logger LOG = LoggerFactory.getLogger(RelayScheduler.class);
    private final OutboxRelay relay;

    public RelayScheduler(OutboxRelay relay) {
        this.relay = relay;
    }

    @Scheduled(fixedDelayString = "${pipeline.relay.interval}")
    public void run() {
        try {
            int n;
            do {
                n = relay.relayOnce();
            } while (n > 0);
        } catch (RuntimeException e) {
            LOG.warn("Relay round failed; the next one retries: {}", e.toString());
        }
    }
}
