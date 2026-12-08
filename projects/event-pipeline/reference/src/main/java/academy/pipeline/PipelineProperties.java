package academy.pipeline;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** The {@code pipeline.*} settings in application.properties. */
@ConfigurationProperties("pipeline")
public record PipelineProperties(String topic, String deadLetterTopic, Relay relay) {

    public record Relay(boolean enabled, Duration interval, int batchSize, int maxAttempts) {}
}
