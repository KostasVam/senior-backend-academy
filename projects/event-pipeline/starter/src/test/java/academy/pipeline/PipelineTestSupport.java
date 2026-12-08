package academy.pipeline;

import static org.junit.jupiter.api.Assertions.fail;

import academy.pipeline.loyalty.LoyaltyListener;
import academy.pipeline.loyalty.LoyaltyProcessor;
import academy.pipeline.orders.OrderService;
import academy.pipeline.outbox.EventPublisher;
import academy.pipeline.outbox.KafkaEventPublisher;
import academy.pipeline.outbox.OutboxRelay;
import academy.pipeline.outbox.RelaySettings;
import academy.pipeline.status.PipelineStatus;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import java.util.function.Predicate;
import javax.sql.DataSource;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.kafka.config.KafkaListenerEndpointRegistry;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Starts PostgreSQL and Kafka in containers, and the application once, for the whole test run.
 * The relay's schedule is off and the listener does not start by itself: each test runs relay
 * rounds and starts the consumer when it wants them, so nothing happens behind its back.
 *
 * <p>Kafka keeps its topics for the whole run, so tests never assume a topic is empty: each one
 * uses its own customers and orders and looks only at its own events. The database's producer
 * tables are emptied before each test.
 *
 * <p>Needs Docker (or another Testcontainers-compatible runtime). Testcontainers removes the
 * containers it started when the tests end; it does not touch any other container.
 */
abstract class PipelineTestSupport {

    /** Pinned images, so every run uses the same PostgreSQL and Kafka. */
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17.6");
    static final KafkaContainer KAFKA = new KafkaContainer("apache/kafka:4.4.0");
    static final String TOPIC = "orders";
    static final String DEAD_LETTER_TOPIC = "orders.dlt";

    static final ConfigurableApplicationContext APP;

    static {
        POSTGRES.start();
        KAFKA.start();
        APP = new SpringApplicationBuilder(PipelineApplication.class).run(
                "--server.port=0",
                "--spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                "--spring.datasource.username=" + POSTGRES.getUsername(),
                "--spring.datasource.password=" + POSTGRES.getPassword(),
                "--spring.kafka.bootstrap-servers=" + KAFKA.getBootstrapServers(),
                "--pipeline.relay.enabled=false",
                "--pipeline.consumer.auto-startup=false");
    }

    final JdbcClient jdbc = JdbcClient.create(APP.getBean(DataSource.class));
    final TransactionTemplate tx = new TransactionTemplate(APP.getBean(PlatformTransactionManager.class));
    final OrderService orders = APP.getBean(OrderService.class);
    final LoyaltyProcessor processor = APP.getBean(LoyaltyProcessor.class);
    final PipelineStatus status = APP.getBean(PipelineStatus.class);
    final EventPublisher kafka = APP.getBean(KafkaEventPublisher.class);
    @SuppressWarnings("unchecked")
    final KafkaTemplate<String, String> template = APP.getBean(KafkaTemplate.class);

    @BeforeEach
    void emptyProducerTables() {
        jdbc.sql("truncate outbox, customer_order restart identity").update();
    }

    @AfterEach
    void stopConsumer() {
        APP.getBean(KafkaListenerEndpointRegistry.class).getListenerContainer(LoyaltyListener.ID).stop();
    }

    /** A new relay instance, as after a restart, publishing through {@code publisher}. */
    OutboxRelay relay(EventPublisher publisher, int maxAttempts) {
        return new OutboxRelay(jdbc, APP.getBean(PlatformTransactionManager.class), publisher, new RelaySettings(100, maxAttempts));
    }

    OutboxRelay relay(EventPublisher publisher) {
        return relay(publisher, 3);
    }

    void startConsumer() {
        APP.getBean(KafkaListenerEndpointRegistry.class).getListenerContainer(LoyaltyListener.ID).start();
    }

    static String newCustomer() {
        return "c-" + UUID.randomUUID();
    }

    long points(String customer) {
        return jdbc.sql("select coalesce(sum(points), 0) from loyalty_account where customer_id = :c").param("c", customer).query(Long.class).single();
    }

    boolean processed(UUID eventId) {
        return jdbc.sql("select count(*) from processed_event where event_id = :id").param("id", eventId).query(Long.class).single() > 0;
    }

    List<UUID> eventIds(UUID orderId) {
        return jdbc.sql("select event_id from outbox where aggregate_id = :key order by id").param("key", orderId.toString()).query(UUID.class).list();
    }

    String outboxStatus(UUID eventId) {
        return jdbc.sql("select status from outbox where event_id = :id").param("id", eventId).query(String.class).single();
    }

    int attempts(UUID eventId) {
        return jdbc.sql("select attempts from outbox where event_id = :id").param("id", eventId).query(Integer.class).single();
    }

    /** The sum of the end offsets of a topic: how many records it has ever received. */
    static long recordsIn(String topic) {
        try (KafkaConsumer<String, String> c = rawConsumer(null)) {
            List<TopicPartition> parts = c.partitionsFor(topic).stream().map(p -> new TopicPartition(topic, p.partition())).toList();
            return c.endOffsets(parts).values().stream().mapToLong(Long::longValue).sum();
        }
    }

    /** Every record in the topic whose key or value matches, read from the start of every partition. */
    static List<ConsumerRecord<String, String>> read(String topic, Predicate<ConsumerRecord<String, String>> wanted) {
        try (KafkaConsumer<String, String> c = rawConsumer(null)) {
            List<TopicPartition> parts = c.partitionsFor(topic).stream().map(p -> new TopicPartition(topic, p.partition())).toList();
            c.assign(parts);
            c.seekToBeginning(parts);
            Map<TopicPartition, Long> end = c.endOffsets(parts);
            List<ConsumerRecord<String, String>> out = new ArrayList<>();
            long deadline = System.nanoTime() + Duration.ofSeconds(30).toNanos();
            while (parts.stream().anyMatch(p -> c.position(p) < end.get(p))) {
                if (System.nanoTime() > deadline) {
                    fail("could not read " + topic + " to its end within 30 s");
                }
                for (ConsumerRecord<String, String> r : c.poll(Duration.ofMillis(200))) {
                    if (wanted.test(r)) {
                        out.add(r);
                    }
                }
            }
            return out;
        }
    }

    static List<ConsumerRecord<String, String>> recordsOf(UUID orderId) {
        return read(TOPIC, r -> orderId.toString().equals(r.key()));
    }

    /** A plain consumer; with a group id it joins that group, and never commits by itself. */
    static KafkaConsumer<String, String> rawConsumer(String groupId) {
        Properties p = new Properties();
        p.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA.getBootstrapServers());
        p.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        p.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        p.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
        p.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        if (groupId != null) {
            p.put(ConsumerConfig.GROUP_ID_CONFIG, groupId);
        }
        return new KafkaConsumer<>(p);
    }

    static void await(String what, Duration limit, BooleanSupplier condition) {
        long deadline = System.nanoTime() + limit.toNanos();
        while (!condition.getAsBoolean()) {
            if (System.nanoTime() > deadline) {
                fail("not within " + limit.toSeconds() + " s: " + what);
            }
            try {
                Thread.sleep(100);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new AssertionError(e);
            }
        }
    }

    /** Stands for the process being killed: not an exception the code under test may handle. */
    static final class SimulatedCrash extends Error {
        SimulatedCrash() {
            super("simulated crash");
        }
    }
}
