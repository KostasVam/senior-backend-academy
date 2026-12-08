package academy.pipeline;

import academy.pipeline.events.InvalidEventException;
import academy.pipeline.outbox.RelaySettings;
import academy.pipeline.status.PipelineMetrics;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.common.TopicPartition;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@Configuration
public class KafkaConfig {

    private static final Logger LOG = LoggerFactory.getLogger(KafkaConfig.class);

    @Bean
    NewTopic ordersTopic(PipelineProperties properties) {
        return TopicBuilder.name(properties.topic()).partitions(3).replicas(1).build();
    }

    @Bean
    NewTopic deadLetterTopic(PipelineProperties properties) {
        return TopicBuilder.name(properties.deadLetterTopic()).partitions(1).replicas(1).build();
    }

    @Bean
    RelaySettings relaySettings(PipelineProperties properties) {
        return new RelaySettings(properties.relay().batchSize(), properties.relay().maxAttempts());
    }

    /**
     * What the listener does with a record it cannot process. A message that can never be
     * processed goes to the dead-letter topic at once, with the error in its headers, and the
     * partition moves on: one bad message must not stop every message behind it. Any other
     * failure is retried twice, half a second apart, and then dead-lettered too. That is short:
     * a database outage of more than a second sends valid events to the dead-letter topic. A
     * production consumer would retry transient failures much longer (or pause the container)
     * and replay its dead letters.
     */
    @Bean
    DefaultErrorHandler errorHandler(KafkaTemplate<String, String> kafka, PipelineProperties properties, PipelineMetrics metrics) {
        DeadLetterPublishingRecoverer deadLetters =
                new DeadLetterPublishingRecoverer(kafka, (record, e) -> new TopicPartition(properties.deadLetterTopic(), -1));
        DefaultErrorHandler handler = new DefaultErrorHandler((record, e) -> {
            deadLetters.accept(record, e);
            metrics.deadLettered();
            LOG.error("Record {}-{}@{} sent to {}: {}", record.topic(), record.partition(), record.offset(), properties.deadLetterTopic(), e.toString());
        }, new FixedBackOff(500L, FixedBackOff.UNLIMITED_ATTEMPTS));
        // MISTAKE: every failure is retried without limit, including a message that can never be
        // processed. It blocks its partition: nothing behind it is consumed.
        return handler;
    }
}
