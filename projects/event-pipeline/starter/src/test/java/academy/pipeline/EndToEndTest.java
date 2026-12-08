package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.outbox.EventPublisher;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

/**
 * Acceptance criteria ac-idempotent, ac-recovery, ac-isolation and ac-order, through Kafka with the listener
 * running. Each test waits for a later event of the same order (same key, same partition), so
 * when it arrives everything before it in that partition has been handled.
 */
@Timeout(value = 120, unit = TimeUnit.SECONDS)
class EndToEndTest extends PipelineTestSupport {

    static final Duration LIMIT = Duration.ofSeconds(45);

    @Test
    void appliesEachEventOnceDespiteDuplicatePublication() {
        String customer = newCustomer();
        UUID order = orders.placeOrder(customer, 25_00);
        orders.cancelOrder(order);
        orders.placeOrder(customer, 7_00);
        EventPublisher twice = row -> {
            kafka.publish(row);
            kafka.publish(row);
        };
        assertEquals(3, relay(twice).relayOnce());
        long duplicatesBefore = status.snapshot().duplicatesSkipped();

        startConsumer();
        UUID cancelled = eventIds(order).get(1);
        await("the cancellation is processed", LIMIT, () -> processed(cancelled));
        await("the second order is processed", LIMIT, () -> points(customer) == 7);
        await("all three duplicates are seen and skipped", LIMIT, () -> status.snapshot().duplicatesSkipped() >= duplicatesBefore + 3);
        assertEquals(7, points(customer), "25 - 25 + 7, each event once");
    }

    /**
     * A consumer of the group reads the placement, commits its database transaction and dies
     * before committing the offset. The listener then gets the placement again, and must not
     * apply it twice.
     */
    @Test
    void recoversAfterAConsumerCrashBeforeTheOffsetCommit() {
        String customer = newCustomer();
        UUID order = orders.placeOrder(customer, 60_00);
        assertEquals(1, relay(kafka).relayOnce());

        try (KafkaConsumer<String, String> crashing = rawConsumer("loyalty")) {
            crashing.subscribe(List.of(TOPIC));
            boolean applied = false;
            long deadline = System.nanoTime() + LIMIT.toNanos();
            while (!applied && System.nanoTime() < deadline) {
                for (ConsumerRecord<String, String> r : crashing.poll(Duration.ofMillis(500))) {
                    if (order.toString().equals(r.key())) {
                        processor.apply(r.value()); // committed in the database
                        applied = true;
                    }
                }
            }
            assertTrue(applied, "the crashing consumer received the placement");
            // closed without commitSync: the offset of the placement is not committed
        }
        assertEquals(60, points(customer));

        orders.cancelOrder(order);
        assertEquals(1, relay(kafka).relayOnce());
        startConsumer();
        UUID cancelled = eventIds(order).get(1);
        await("the cancellation is processed", LIMIT, () -> processed(cancelled));
        assertEquals(0, points(customer), "the redelivered placement was not applied again: 60 - 60");
    }

    /**
     * A message that can never be processed arrives first in a partition. It goes to the
     * dead-letter topic, and the valid event behind it is still processed.
     */
    @Test
    void movesAPoisonMessageAsideAndKeepsGoing() {
        String customer = newCustomer();
        UUID order = orders.placeOrder(customer, 15_00);
        String poison = "{not json " + UUID.randomUUID();
        template.send(TOPIC, order.toString(), poison).join(); // same key: same partition, before the event
        assertEquals(1, relay(kafka).relayOnce());
        long deadBefore = status.snapshot().deadLettered();

        startConsumer();
        UUID placed = eventIds(order).get(0);
        await("the valid event behind the poison message is processed", LIMIT, () -> processed(placed));
        assertEquals(15, points(customer));
        await("the poison message is in the dead-letter topic", LIMIT,
                () -> !read(DEAD_LETTER_TOPIC, r -> poison.equals(r.value())).isEmpty());
        assertTrue(status.snapshot().deadLettered() > deadBefore);
    }

    /**
     * Events are keyed by order id: all events of one order go to one partition, in the order
     * they happened, across a topic of three partitions. Order between different orders is not
     * promised, and nothing here relies on it.
     */
    @Test
    void keepsTheOrderOfEachOrdersEvents() {
        String customer = newCustomer();
        List<UUID> placed = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            UUID order = orders.placeOrder(customer, 10_00);
            orders.cancelOrder(order);
            placed.add(order);
        }
        assertEquals(12, relay(kafka).relayOnce());

        for (UUID order : placed) {
            List<ConsumerRecord<String, String>> records = recordsOf(order);
            assertEquals(2, records.size());
            assertEquals(records.get(0).partition(), records.get(1).partition(), "one order, one partition");
            assertTrue(records.get(0).offset() < records.get(1).offset());
            assertEquals(OrderEvent.Type.OrderPlaced, OrderEvent.fromJson(records.get(0).value()).type());
        }

        startConsumer();
        for (UUID order : placed) {
            UUID cancelled = eventIds(order).get(1);
            await("cancellation of " + order, LIMIT, () -> processed(cancelled));
        }
        assertEquals(0, points(customer));
    }
}
