package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.tracing.TraceParent;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.clients.consumer.OffsetAndMetadata;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.KafkaException;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.header.Header;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.kafka.support.ProducerListener;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Acceptance criteria ac-correlation, ac-trace-context and ac-redaction: the correlation id and
 * the traceparent travel from an HTTP request through the outbox, the relay and Kafka into the
 * consumer's JSON log lines, and the customer's e-mail address never reaches a log.
 *
 * <p>The log lines are read from the captured console output, which the application writes as
 * one JSON object per line. Each test waits for the consumer's line about its own order.
 *
 * <p>The topic and the consumer group are shared with the other test classes. Before each test,
 * the group's offsets are moved to the end of the topic, so that a record an earlier test left
 * behind (for example a poison message an incorrect error handler never gets past) cannot decide
 * these tests.
 */
@ExtendWith(OutputCaptureExtension.class)
class TraceContextTest extends PipelineTestSupport {

    static final JsonMapper JSON = JsonMapper.shared();
    static final HttpClient HTTP = HttpClient.newHttpClient();
    /** The listener's consumer group (its id). */
    static final String GROUP = "loyalty";

    @BeforeEach
    void consumeOnlyWhatThisTestSends() {
        // Retried: the stopped listener may still be leaving the group for a moment.
        await("the consumer group's offsets moved to the end of " + TOPIC, Duration.ofSeconds(60), () -> {
            try (KafkaConsumer<String, String> c = rawConsumer(GROUP)) {
                List<TopicPartition> parts = c.partitionsFor(TOPIC).stream().map(p -> new TopicPartition(TOPIC, p.partition())).toList();
                c.assign(parts);
                c.seekToEnd(parts);
                Map<TopicPartition, OffsetAndMetadata> end = new HashMap<>();
                for (TopicPartition p : parts) {
                    end.put(p, new OffsetAndMetadata(c.position(p)));
                }
                c.commitSync(end);
                return true;
            } catch (KafkaException e) {
                return false;
            }
        });
    }

    @Test
    void theConsumerLogsTheProducersCorrelationId(CapturedOutput output) throws Exception {
        String correlation = "checkout-" + UUID.randomUUID();
        UUID order = placeOverHttp(newCustomer(), null, correlation, null);
        assertEquals(correlation, outboxColumn(order, "correlation_id"), "the outbox row keeps the request's correlation id");

        assertEquals(1, relay(kafka).relayOnce());
        assertEquals(Optional.of(correlation), header(single(recordsOf(order)), "correlation-id"), "the relay copies it into a header");

        startConsumer();
        JsonNode line = consumerLine(output, order);
        assertEquals(correlation, text(line, "correlationId"), "the consumer's log line carries the producer's correlation id");
        assertTrue(text(line, "traceId") != null, "and a trace id");
    }

    @Test
    void theTraceparentSurvivesTheRelayWithANewParentId(CapturedOutput output) throws Exception {
        TraceParent caller = TraceParent.newTrace();
        String incoming = "00-" + caller.traceId() + "-" + caller.parentId() + "-01";
        String state = "congo=t61rcWkgMzE,rojo=00f067aa0ba902b7";
        UUID order = placeOverHttp(newCustomer(), null, null, incoming, state);
        assertEquals(state, outboxColumn(order, "tracestate"), "the outbox row keeps the received tracestate");

        TraceParent producer = TraceParent.parse(outboxColumn(order, "traceparent")).orElseThrow();
        assertEquals(caller.traceId(), producer.traceId(), "the producer continues the caller's trace");
        assertNotEquals(caller.parentId(), producer.parentId(), "with its own span id");

        assertEquals(1, relay(kafka).relayOnce());
        ConsumerRecord<String, String> record = single(recordsOf(order));
        assertEquals(Optional.of(producer.header()), header(record, "traceparent"),
                "the relay copies the producer's traceparent into a header, unchanged");
        assertEquals(Optional.of(state), header(record, "tracestate"), "and the tracestate, unchanged");

        startConsumer();
        JsonNode line = consumerLine(output, order);
        assertEquals(caller.traceId(), text(line, "traceId"), "the same trace id end to end");
        assertEquals(producer.parentId(), text(line, "parentSpanId"), "the consumer's parent is the producer's span");
        String span = text(line, "spanId");
        assertTrue(span != null && span.matches("[0-9a-f]{16}"), "a span id of its own: " + span);
        assertNotEquals(producer.parentId(), span);
        assertNotEquals(caller.parentId(), span);
    }

    @Test
    void startsANewTraceWhenTheTraceparentIsMissingOrInvalid(CapturedOutput output) throws Exception {
        String customer = newCustomer();
        UUID order = UUID.randomUUID();
        OrderEvent event = OrderEvent.placed(order, customer, 8_00);
        String invalid = "00-" + "0".repeat(32) + "-00f067aa0ba902b7-01";
        ProducerRecord<String, String> record = new ProducerRecord<>(TOPIC, event.key(), event.toJson());
        record.headers().add("traceparent", invalid.getBytes(StandardCharsets.UTF_8)); // and no correlation-id
        template.send(record).get();

        startConsumer();
        JsonNode line = consumerLine(output, order);
        assertEquals(8, points(customer), "the event is processed, not refused");
        String trace = text(line, "traceId");
        assertTrue(trace != null && trace.matches("[0-9a-f]{32}") && !trace.equals("0".repeat(32)), "a new trace: " + trace);
        assertNull(text(line, "parentSpanId"), "a new trace has no parent");
        String correlation = text(line, "correlationId");
        assertNotNull(correlation, "a correlation id is assigned");
        assertFalse(correlation.isBlank());
    }

    @Test
    void theCustomerEmailNeverAppearsInTheLogs(CapturedOutput output) throws Exception {
        String email = "probe-" + UUID.randomUUID() + "@example.invalid";
        UUID order = placeOverHttp(newCustomer(), email, null, null);
        String payload = jdbc.sql("select payload from outbox where aggregate_id = :key").param("key", order.toString()).query(String.class).single();
        assertTrue(payload.contains(email), "the event carries the address for the services that need it");

        assertEquals(1, relay(kafka).relayOnce());
        startConsumer();
        consumerLine(output, order);
        assertFalse(output.getAll().contains(email), "the e-mail address appears in the log output");
    }

    @Test
    void aFailedSendLogsNoRecordContents(CapturedOutput output) {
        String email = "probe-" + UUID.randomUUID() + "@example.invalid";
        @SuppressWarnings("unchecked")
        ProducerListener<Object, Object> listener = APP.getBean(ProducerListener.class);
        // The value starts with the address, so even a listener that logs only the first 100
        // characters of a record (Spring Kafka's default) would write it.
        listener.onError(new ProducerRecord<>(TOPIC, "key", "{\"customerEmail\":\"" + email + "\"}"), null,
                new RuntimeException("simulated send failure"));
        assertTrue(output.getAll().contains("simulated send failure"), "the failure itself is logged");
        assertFalse(output.getAll().contains(email), "the record's contents are not");
    }

    // --- helpers ------------------------------------------------------------------------

    /** POST /orders through the running application, with the given headers when not null. */
    UUID placeOverHttp(String customer, String email, String correlationId, String traceparent) throws Exception {
        return placeOverHttp(customer, email, correlationId, traceparent, null);
    }

    UUID placeOverHttp(String customer, String email, String correlationId, String traceparent, String tracestate) throws Exception {
        String port = APP.getEnvironment().getProperty("local.server.port");
        String body = email == null
                ? "{\"customerId\":\"" + customer + "\",\"amountCents\":1200}"
                : "{\"customerId\":\"" + customer + "\",\"customerEmail\":\"" + email + "\",\"amountCents\":1200}";
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/orders"))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));
        if (correlationId != null) {
            request.header("X-Correlation-Id", correlationId);
        }
        if (traceparent != null) {
            request.header("traceparent", traceparent);
        }
        if (tracestate != null) {
            request.header("tracestate", tracestate);
        }
        HttpResponse<String> response = HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertEquals(201, response.statusCode(), response.body());
        if (correlationId != null) {
            assertEquals(Optional.of(correlationId), response.headers().firstValue("X-Correlation-Id"));
        }
        return UUID.fromString(JSON.readTree(response.body()).get("orderId").asString());
    }

    String outboxColumn(UUID order, String column) {
        return jdbc.sql("select " + column + " from outbox where aggregate_id = :key").param("key", order.toString()).query(String.class).single();
    }

    static ConsumerRecord<String, String> single(List<ConsumerRecord<String, String>> records) {
        assertEquals(1, records.size(), "records of the order");
        return records.get(0);
    }

    static Optional<String> header(ConsumerRecord<?, ?> record, String name) {
        Header h = record.headers().lastHeader(name);
        return h == null ? Optional.empty() : Optional.of(new String(h.value(), StandardCharsets.UTF_8));
    }

    /** Waits for the consumer's JSON log line about the order's event (the record's key is the order id). */
    static JsonNode consumerLine(CapturedOutput output, UUID order) {
        JsonNode[] found = new JsonNode[1];
        await("the consumer's log line for order " + order, Duration.ofSeconds(45), () -> {
            for (String line : output.getAll().split("\\R")) {
                JsonNode node = jsonLine(line);
                if (node != null && order.toString().equals(text(node, "key")) && "event applied".equals(text(node, "message"))) {
                    found[0] = node;
                    return true;
                }
            }
            return false;
        });
        return found[0];
    }

    static JsonNode jsonLine(String line) {
        String l = line.strip();
        if (!l.startsWith("{")) {
            return null;
        }
        try {
            return JSON.readTree(l);
        } catch (RuntimeException e) {
            return null;
        }
    }

    static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asString();
    }
}
