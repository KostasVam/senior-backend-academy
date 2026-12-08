package academy.pipeline.loyalty;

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
    public void onMessage(String payload) {
        processor.apply(payload);
    }
}
