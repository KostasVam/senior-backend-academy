package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.outbox.EventPublisher;
import academy.pipeline.outbox.PublishException;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.testcontainers.DockerClientFactory;

/**
 * Acceptance criteria ac-relay, ac-retry and ac-order. The relay is driven round by round; its
 * publisher is the real Kafka publisher, wrapped where a test needs a failure at an exact point.
 */
class RelayTest extends PipelineTestSupport {

    @Test
    void publishesPendingEventsAndMarksThem() {
        UUID a = orders.placeOrder(newCustomer(), 10_00);
        UUID b = orders.placeOrder(newCustomer(), 20_00);

        assertEquals(2, relay(kafka).relayOnce());
        assertEquals(0, relay(kafka).relayOnce(), "nothing left");
        for (UUID order : List.of(a, b)) {
            UUID event = eventIds(order).get(0);
            assertEquals("PUBLISHED", outboxStatus(event));
            List<ConsumerRecord<String, String>> records = recordsOf(order);
            assertEquals(1, records.size());
            assertTrue(records.get(0).value().contains(event.toString()), "the payload is the outbox payload");
        }
    }

    /** Stands for the process stopping after the commit and before any relay round. */
    @Test
    void publishesWhatWasCommittedBeforeARestart() {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        assertEquals(1, status.snapshot().pending());

        assertEquals(1, relay(kafka).relayOnce(), "a new relay instance finds the committed event");
        assertEquals(1, recordsOf(order).size());
    }

    @Test
    void keepsAFailedEventPendingAndRetriesIt() {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        UUID event = eventIds(order).get(0);
        AtomicInteger calls = new AtomicInteger();
        EventPublisher failsOnce = row -> {
            if (calls.getAndIncrement() == 0) {
                throw new IllegalStateException("broker said no");
            }
            kafka.publish(row);
        };
        var relay = relay(failsOnce);

        assertEquals(0, relay.relayOnce());
        assertEquals("PENDING", outboxStatus(event));
        assertEquals(1, attempts(event));
        String error = jdbc.sql("select last_error from outbox where event_id = :id").param("id", event).query(String.class).single();
        assertTrue(error.contains("broker said no"), "the error is recorded: " + error);
        assertEquals(0, recordsOf(order).size(), "a failed publication is not in Kafka");

        assertEquals(1, relay.relayOnce());
        assertEquals("PUBLISHED", outboxStatus(event));
        assertEquals(1, recordsOf(order).size());
    }

    @Test
    void parksAnEventThatCanNeverBePublishedAndMovesOn() {
        UUID broken = orders.placeOrder(newCustomer(), 10_00);
        UUID next = orders.placeOrder(newCustomer(), 20_00);
        AtomicInteger brokenCalls = new AtomicInteger();
        EventPublisher rejectsOne = row -> {
            if (row.key().equals(broken.toString())) {
                brokenCalls.incrementAndGet();
                throw new IllegalStateException("record too large");
            }
            kafka.publish(row);
        };
        var relay = relay(rejectsOne, 3);

        assertEquals(0, relay.relayOnce());
        assertEquals(0, relay.relayOnce());
        assertEquals(0, relay.relayOnce());
        assertEquals("FAILED", outboxStatus(eventIds(broken).get(0)), "parked after 3 attempts");
        assertEquals(3, attempts(eventIds(broken).get(0)));

        assertEquals(1, relay.relayOnce(), "the events behind it move on");
        assertEquals(3, brokenCalls.get(), "a parked event is not tried again");
        assertEquals("PUBLISHED", outboxStatus(eventIds(next).get(0)));
        assertEquals(1, status.snapshot().failed());
    }

    /**
     * The broker is unavailable for longer than maxAttempts rounds. That is no reason to give up
     * on an event: it must stay PENDING, in its place, until the broker is back.
     */
    @Test
    void neverParksAnEventWhileTheBrokerIsUnavailable() {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        UUID event = eventIds(order).get(0);
        AtomicInteger calls = new AtomicInteger();
        EventPublisher unavailable = row -> {
            if (calls.getAndIncrement() < 5) {
                throw new PublishException("broker not available", null, true);
            }
            kafka.publish(row);
        };
        var relay = relay(unavailable, 3);

        for (int i = 0; i < 5; i++) {
            assertEquals(0, relay.relayOnce());
        }
        assertEquals("PENDING", outboxStatus(event), "five unavailable rounds with maxAttempts 3: still waiting");
        assertEquals(5, attempts(event), "the attempts are still counted");
        assertEquals(1, relay.relayOnce());
        assertEquals("PUBLISHED", outboxStatus(event));
    }

    /**
     * The first publication of a round fails. Nothing after it may be published in that round:
     * otherwise the cancellation of an order could reach Kafka before its placement.
     */
    @Test
    void stopsAtAFailureSoLaterEventsCannotOvertakeIt() {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        orders.cancelOrder(order);
        UUID other = orders.placeOrder(newCustomer(), 20_00);
        AtomicInteger calls = new AtomicInteger();
        EventPublisher firstFails = row -> {
            if (calls.getAndIncrement() == 0) {
                throw new IllegalStateException("leader not available");
            }
            kafka.publish(row);
        };
        var relay = relay(firstFails);

        assertEquals(0, relay.relayOnce());
        assertEquals(0, recordsOf(order).size(), "the cancellation must not go ahead of its placement");
        assertEquals(0, recordsOf(other).size(), "nothing after a failed event is published in that round");

        assertEquals(3, relay.relayOnce());
        List<ConsumerRecord<String, String>> records = recordsOf(order);
        assertEquals(2, records.size());
        assertTrue(records.get(0).value().contains("OrderPlaced") && records.get(1).value().contains("OrderCancelled"), "placement first");
    }

    /**
     * The event reaches Kafka, then the process dies before marking it. The row must stay PENDING
     * and be published again: a duplicate in Kafka, which the consumer has to tolerate, instead
     * of a lost event.
     */
    @Test
    void publishesAgainAfterACrashBetweenSendAndMark() {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        UUID event = eventIds(order).get(0);
        EventPublisher crashAfterSend = row -> {
            kafka.publish(row);
            throw new SimulatedCrash();
        };

        assertThrows(SimulatedCrash.class, () -> relay(crashAfterSend).relayOnce());
        assertEquals("PENDING", outboxStatus(event), "the mark was not committed");
        assertEquals(1, recordsOf(order).size());

        assertEquals(1, relay(kafka).relayOnce(), "after the restart it is published again");
        assertEquals("PUBLISHED", outboxStatus(event));
        List<ConsumerRecord<String, String>> records = recordsOf(order);
        assertEquals(2, records.size(), "at least once: the event is in Kafka twice");
        assertEquals(records.get(0).value(), records.get(1).value(), "the same event, with the same id");
    }

    /**
     * Kafka stops answering (the container is paused) for more rounds than maxAttempts. Each
     * round must give up within the producer's timeouts; the event must stay PENDING, because
     * the real publisher reports an unavailable broker as retriable; and it is delivered once
     * Kafka is back.
     */
    @Test
    @Timeout(value = 120, unit = TimeUnit.SECONDS)
    void deliversAfterTheBrokerWasUnavailable() {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        UUID event = eventIds(order).get(0);
        var relay = relay(kafka, 2);
        var docker = DockerClientFactory.instance().client();

        docker.pauseContainerCmd(KAFKA.getContainerId()).exec();
        try {
            for (int round = 1; round <= 3; round++) {
                long start = System.nanoTime();
                assertEquals(0, relay.relayOnce());
                assertTrue(Duration.ofNanos(System.nanoTime() - start).toSeconds() < 20, "the producer's timeouts bound the wait");
                assertEquals("PENDING", outboxStatus(event), "an unavailable broker is no reason to park the event (round " + round + ")");
            }
            assertEquals(3, attempts(event));
        } finally {
            docker.unpauseContainerCmd(KAFKA.getContainerId()).exec();
        }

        await("the event is published once Kafka is back", Duration.ofSeconds(60), () -> relay.relayOnce() == 1 || "PUBLISHED".equals(outboxStatus(event)));
        assertEquals("PUBLISHED", outboxStatus(event));
        assertTrue(recordsOf(order).size() >= 1);
    }

    /**
     * Relay A is in the middle of publishing an order's placement when the order is cancelled
     * and relay B runs. B must not publish the cancellation ahead of the placement: it either
     * does nothing or waits for A.
     */
    @Test
    @Timeout(value = 60, unit = TimeUnit.SECONDS)
    void twoRelaysNeverPublishOutOfOrder() throws Exception {
        UUID order = orders.placeOrder(newCustomer(), 10_00);
        CountDownLatch inside = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        EventPublisher slow = row -> {
            if (inside.getCount() > 0) {
                inside.countDown();
                try {
                    release.await();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
            kafka.publish(row);
        };

        CompletableFuture<Integer> a = CompletableFuture.supplyAsync(() -> relay(slow).relayOnce());
        assertTrue(inside.await(20, TimeUnit.SECONDS), "relay A started publishing");
        orders.cancelOrder(order); // committed while A is still busy with the placement
        CompletableFuture<Integer> b = CompletableFuture.supplyAsync(() -> relay(kafka).relayOnce());
        try {
            b.get(2, TimeUnit.SECONDS);
        } catch (java.util.concurrent.TimeoutException waiting) {
            // B waits for A: also safe
        }
        release.countDown();
        int total = a.get(30, TimeUnit.SECONDS) + b.get(30, TimeUnit.SECONDS);
        total += relay(kafka).relayOnce(); // whatever is still pending

        assertEquals(2, total, "each event published once");
        List<ConsumerRecord<String, String>> records = recordsOf(order);
        assertEquals(2, records.size());
        assertTrue(records.get(0).value().contains("OrderPlaced"), "the placement is first in the partition");
    }
}
