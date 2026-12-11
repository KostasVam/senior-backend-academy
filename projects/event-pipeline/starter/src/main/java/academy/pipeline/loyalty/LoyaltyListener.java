package academy.pipeline.loyalty;

import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Receives the order events. The container commits a record's offset only after this method
 * returns, that is after the database transaction committed (ack-mode=record). A crash in
 * between redelivers the record, and the processor recognises it.
 */
@Component
public class LoyaltyListener {

    public static final String ID = "loyalty";
    private final LoyaltyProcessor processor;

    public LoyaltyListener(LoyaltyProcessor processor) {
        this.processor = processor;
    }

    @KafkaListener(id = ID, topics = "${pipeline.topic}", autoStartup = "${pipeline.consumer.auto-startup:true}")
    public void onMessage(ConsumerRecord<String, String> record) {
        // Stage "operate": handle the record in the context its headers carry (LogContext.open,
        // with every tracestate header combined with ","; closed before the method returns), and log one line per record: "event applied" or
        // "duplicate event skipped", with the record's key (as "key") and the payload passed
        // through LogRedaction.redactPayload. Choose the level, and say why.
        processor.apply(record.value());
    }
}
