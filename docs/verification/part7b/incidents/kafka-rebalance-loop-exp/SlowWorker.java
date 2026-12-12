import java.time.Duration;
import java.util.*;
import org.apache.kafka.clients.consumer.*;
import org.apache.kafka.common.TopicPartition;

// Consumer whose processing per record is slow: args key=value
// topic group client maxPollRecords pollIntervalMs sleepMs [instance=<group.instance.id>] [seconds=<run time>]
public class SlowWorker {
  static long t0 = System.currentTimeMillis();
  static void log(String c, String s) { System.out.printf("APP t=%6.1fs %s %s%n", (System.currentTimeMillis() - t0) / 1000.0, c, s); }
  public static void main(String[] a) throws Exception {
    Map<String, String> o = new HashMap<>();
    for (String kv : a) { String[] p = kv.split("=", 2); o.put(p[0], p[1]); }
    String c = o.get("client");
    Properties p = new Properties();
    p.put("bootstrap.servers", "localhost:9092");
    p.put("group.id", o.get("group"));
    p.put("client.id", c);
    p.put("key.deserializer", "org.apache.kafka.common.serialization.StringDeserializer");
    p.put("value.deserializer", "org.apache.kafka.common.serialization.StringDeserializer");
    p.put("enable.auto.commit", "false");
    p.put("auto.offset.reset", "earliest");
    p.put("max.poll.records", o.get("maxPollRecords"));
    p.put("max.poll.interval.ms", o.get("pollIntervalMs"));
    if (o.containsKey("instance")) p.put("group.instance.id", o.get("instance"));
    long sleep = Long.parseLong(o.get("sleepMs"));
    long until = System.currentTimeMillis() + 1000L * Long.parseLong(o.getOrDefault("seconds", "60"));
    try (KafkaConsumer<String, String> k = new KafkaConsumer<>(p)) {
      k.subscribe(List.of(o.get("topic")), new ConsumerRebalanceListener() {
        public void onPartitionsRevoked(Collection<TopicPartition> ps) { log(c, "REVOKED " + ps); }
        public void onPartitionsAssigned(Collection<TopicPartition> ps) { log(c, "ASSIGNED " + ps); }
        public void onPartitionsLost(Collection<TopicPartition> ps) { log(c, "LOST " + ps); }
      });
      while (System.currentTimeMillis() < until) {
        ConsumerRecords<String, String> rs = k.poll(Duration.ofSeconds(1));
        if (rs.isEmpty()) continue;
        ConsumerRecord<String, String> first = rs.iterator().next();
        log(c, "POLLED " + rs.count() + " records, first " + first.topic() + "-" + first.partition() + "@" + first.offset());
        for (ConsumerRecord<String, String> r : rs) Thread.sleep(sleep);
        try {
          k.commitSync();
          log(c, "COMMITTED after " + rs.count() + " records");
        } catch (CommitFailedException e) {
          log(c, "COMMIT FAILED after " + rs.count() + " records: " + e.getMessage());
        } catch (Exception e) {
          log(c, "COMMIT ERROR " + e.getClass().getSimpleName() + ": " + e.getMessage());
        }
      }
    }
  }
}
