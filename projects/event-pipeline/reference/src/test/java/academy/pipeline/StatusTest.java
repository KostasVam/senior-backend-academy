package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.outbox.EventPublisher;
import academy.pipeline.status.PipelineStatus;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Acceptance criterion ac-observable: the state an operator watches. */
class StatusTest extends PipelineTestSupport {

    @Test
    void reportsTheOutboxBacklogItsAgeAndParkedEvents() throws InterruptedException {
        PipelineStatus.Snapshot empty = status.snapshot();
        assertEquals(0, empty.pending());
        assertEquals(Duration.ZERO, empty.oldestPendingAge(), "no backlog, no age");

        orders.placeOrder(newCustomer(), 10_00);
        orders.placeOrder(newCustomer(), 20_00);
        Thread.sleep(50);
        PipelineStatus.Snapshot backlog = status.snapshot();
        assertEquals(2, backlog.pending());
        assertTrue(backlog.oldestPendingAge().toMillis() >= 50, "age of the oldest pending event: " + backlog.oldestPendingAge());

        EventPublisher down = row -> {
            throw new IllegalStateException("down");
        };
        relay(down, 1).relayOnce();
        PipelineStatus.Snapshot parked = status.snapshot();
        assertEquals(1, parked.failed());
        assertEquals(1, parked.pending());

        relay(kafka).relayOnce();
        PipelineStatus.Snapshot after = status.snapshot();
        assertEquals(0, after.pending());
        assertEquals(1, after.published());
        assertEquals(1, after.failed(), "a parked event stays visible until someone deals with it");
        assertEquals(Duration.ZERO, after.oldestPendingAge());
    }

    @Test
    void reportsConsumerProgressAndSkippedDuplicates() {
        PipelineStatus.Snapshot before = status.snapshot();
        String payload = OrderEvent.placed(UUID.randomUUID(), newCustomer(), 10_00).toJson();
        processor.apply(payload);
        processor.apply(payload);
        PipelineStatus.Snapshot after = status.snapshot();
        assertEquals(before.processed() + 1, after.processed());
        assertEquals(before.duplicatesSkipped() + 1, after.duplicatesSkipped());
        assertFalse(after.processed() < 1);
    }
}
