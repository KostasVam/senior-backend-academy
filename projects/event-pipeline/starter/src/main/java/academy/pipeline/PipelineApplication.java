package academy.pipeline;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * The order service (producer side), the outbox relay and the loyalty service (consumer side),
 * in one application so the project builds and runs as one unit. The two sides share nothing
 * but the database server: no transaction spans both, and they talk only through Kafka.
 */
@SpringBootApplication
@EnableScheduling
@ConfigurationPropertiesScan
public class PipelineApplication {

    public static void main(String[] args) {
        SpringApplication.run(PipelineApplication.class, args);
    }
}
