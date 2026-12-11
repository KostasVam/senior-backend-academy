package academy.pipeline.tracing;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.support.LoggingProducerListener;
import org.springframework.kafka.support.ProducerListener;

/**
 * Libraries log too. Spring Kafka's default producer listener logs the key and the first 100
 * characters of the value of every record it fails to send; that value is an event payload with
 * personal data in it.
 */
@Configuration
public class LoggingConfig {

    @Bean
    ProducerListener<Object, Object> kafkaProducerListener() {
        // Stage "operate": this is Spring Kafka's default. Decide what it may log when a send fails.
        return new LoggingProducerListener<>();
    }
}
