package academy.pipeline.loyalty;

import academy.pipeline.tracing.LogContext;
import academy.pipeline.tracing.LogRedaction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.common.header.Header;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Receives the order events. The container commits a record's offset only after this method
 * returns, that is after the database transaction committed (ack-mode=record). A crash in
 * between redelivers the record, and the processor recognises it.
 *
 * <p>Each record is handled in the context its headers carry: the producer's correlation id
 * (or a new one) and the trace its traceparent continues (or a new trace). The scope restores the
 * MDC when the method returns, before the container's thread takes the next record.
 *
 * <p>Levels: INFO for a record handled, including a skipped duplicate, which at-least-once
 * delivery makes normal (a burst of them is visible in the status counters). A parked outbox
 * event (OutboxRelay) and a dead-lettered record (KafkaConfig) are ERROR: someone must act.
 */
@Component
public class LoyaltyListener {

    public static final String ID = "loyalty";
    private static final Logger LOG = LoggerFactory.getLogger(LoyaltyListener.class);

    private final LoyaltyProcessor processor;

    public LoyaltyListener(LoyaltyProcessor processor) {
        this.processor = processor;
    }

    @KafkaListener(id = ID, topics = "${pipeline.topic}", autoStartup = "${pipeline.consumer.auto-startup:true}")
    public void onMessage(ConsumerRecord<String, String> record) {
        // MISTAKE: the context is opened but never closed. The next open() overwrites the ids, so
        // this record's own line looks right, but between records, and in every line the
        // container or the error handler writes on this thread, the last record's ids remain.
        LogContext.open(
                header(record, LogContext.CORRELATION_HEADER),
                header(record, LogContext.TRACEPARENT_HEADER),
                tracestate(record));
        boolean applied = processor.apply(record.value());
        LOG.atInfo()
                .setMessage(applied ? "event applied" : "duplicate event skipped")
                .addKeyValue("topic", record.topic())
                .addKeyValue("partition", record.partition())
                .addKeyValue("offset", record.offset())
                .addKeyValue("key", record.key())
                .addKeyValue("event", LogRedaction.redactPayload(record.value()))
                .log();
    }

    /** Every tracestate header, combined in order as the specification requires; null if none. */
    private static String tracestate(ConsumerRecord<?, ?> record) {
        List<String> fields = new ArrayList<>();
        for (Header h : record.headers().headers(LogContext.TRACESTATE_HEADER)) {
            if (h.value() != null) {
                fields.add(new String(h.value(), StandardCharsets.UTF_8));
            }
        }
        return fields.isEmpty() ? null : String.join(",", fields);
    }

    private static String header(ConsumerRecord<?, ?> record, String name) {
        Header h = record.headers().lastHeader(name);
        return h == null || h.value() == null ? null : new String(h.value(), StandardCharsets.UTF_8);
    }
}
