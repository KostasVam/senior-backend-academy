package academy.pipeline.outbox;

import academy.pipeline.PipelineProperties;
import academy.pipeline.tracing.LogContext;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.errors.RetriableException;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

/**
 * Publishes to the orders topic, keyed by order id, and waits for the acknowledgement. The
 * producer settings (acks=all, idempotence, max.block.ms, delivery.timeout.ms) are in
 * application.properties; the wait here is only a safety net above them.
 *
 * <p>The row's correlation id, traceparent and tracestate go with the record as the headers
 * {@code correlation-id}, {@code traceparent} and {@code tracestate}, unchanged: the relay only
 * carries the producer's context across the broker, it does not act as a hop of its own.
 */
@Component
public class KafkaEventPublisher implements EventPublisher {

    private final KafkaTemplate<String, String> kafka;
    private final String topic;

    public KafkaEventPublisher(KafkaTemplate<String, String> kafka, PipelineProperties properties) {
        this.kafka = kafka;
        this.topic = properties.topic();
    }

    @Override
    public void publish(OutboxRow row) {
        try {
            kafka.send(record(row)).get(15, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new PublishException("interrupted while publishing event " + row.eventId(), e, true);
        } catch (ExecutionException | TimeoutException e) {
            Throwable cause = e instanceof ExecutionException ? e.getCause() : e;
            throw new PublishException("could not publish event " + row.eventId() + ": " + cause, cause, retriable(cause));
        } catch (RuntimeException e) {
            // send() can also throw at once instead of failing the future. In the author's
            // broker-outage experiment it did: KafkaTemplate reported "Send failed" synchronously
            // while the broker was down. Classify it the same way.
            throw new PublishException("could not publish event " + row.eventId() + ": " + e + " (cause: " + e.getCause() + ")", e, retriable(e));
        }
    }

    private ProducerRecord<String, String> record(OutboxRow row) {
        ProducerRecord<String, String> record = new ProducerRecord<>(topic, row.key(), row.payload());
        if (row.correlationId() != null) {
            record.headers().add(LogContext.CORRELATION_HEADER, row.correlationId().getBytes(StandardCharsets.UTF_8));
        }
        if (row.traceparent() != null) {
            record.headers().add(LogContext.TRACEPARENT_HEADER, row.traceparent().getBytes(StandardCharsets.UTF_8));
        }
        if (row.tracestate() != null) {
            record.headers().add(LogContext.TRACESTATE_HEADER, row.tracestate().getBytes(StandardCharsets.UTF_8));
        }
        return record;
    }

    /**
     * Kafka marks the errors that can go away by themselves (timeouts, a leader not available,
     * not enough replicas, network errors) as RetriableException. Spring wraps them, so look along the
     * causes.
     */
    static boolean retriable(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof RetriableException || t instanceof TimeoutException) {
                return true;
            }
        }
        return false;
    }
}
