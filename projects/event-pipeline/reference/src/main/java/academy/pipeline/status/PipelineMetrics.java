package academy.pipeline.status;

import java.util.concurrent.atomic.LongAdder;
import org.springframework.stereotype.Component;

/** In-process counters of this instance; a real service would export them (for example to Prometheus). */
@Component
public class PipelineMetrics {

    private final LongAdder duplicatesSkipped = new LongAdder();
    private final LongAdder deadLettered = new LongAdder();

    public void duplicateSkipped() {
        duplicatesSkipped.increment();
    }

    public void deadLettered() {
        deadLettered.increment();
    }

    public long duplicatesSkipped() {
        return duplicatesSkipped.sum();
    }

    public long deadLetteredCount() {
        return deadLettered.sum();
    }
}
