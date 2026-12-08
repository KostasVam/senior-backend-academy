package academy.pipeline;

import academy.pipeline.outbox.RelaySettings;
import academy.pipeline.status.PipelineMetrics;
import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DefaultErrorHandler;

@Configuration
public class KafkaConfig {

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
     * What the listener does with a record it cannot process. Spring Kafka's default retries a
     * failing record 9 times without delay, then logs it and moves on. Stage "poison": decide
     * which failures are worth retrying, and where a record that can never be processed goes
     * (the dead-letter topic is {@code pipeline.dead-letter-topic}); count it with
     * {@code metrics.deadLettered()}.
     */
    @Bean
    DefaultErrorHandler errorHandler(KafkaTemplate<String, String> kafka, PipelineProperties properties, PipelineMetrics metrics) {
        return new DefaultErrorHandler();
    }
}
