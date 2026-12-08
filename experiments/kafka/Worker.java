// Minimal consumer used by the experiments. Compile on the host (the image has only a JRE): javac --release 11 -cp kafka-clients-4.1.0.jar -d cls Worker.java
// run in the container: java -cp "/opt/kafka/libs/*:/tmp/cls" Worker k=v ...
// keys: idem=<file> (idempotent consumer), topic group client mode(normal|noCommit|commitFirst|processFirst) session(ms) protocol(classic|consumer)
import java.time.Duration;
import java.util.*;
import org.apache.kafka.clients.consumer.*;
import org.apache.kafka.common.TopicPartition;

public class Worker {
  static long t0 = System.currentTimeMillis();
  static void log(String c, String m) { System.out.printf("%6d %s %s%n", System.currentTimeMillis() % 1000000, c, m); }

  public static void main(String[] a) throws Exception {
    Map<String, String> o = new HashMap<>(Map.of("session", "6000", "mode", "normal", "protocol", "classic", "max", "100"));
    for (String s : a) { String[] kv = s.split("=", 2); o.put(kv[0], kv[1]); }
    String c = o.get("client");
    Properties p = new Properties();
    p.put("bootstrap.servers", "localhost:9092");
    p.put("group.id", o.get("group"));
    p.put("client.id", c);
    p.put("enable.auto.commit", "false");
    p.put("auto.offset.reset", "earliest");
    p.put("max.poll.records", o.get("max"));
    p.put("key.deserializer", "org.apache.kafka.common.serialization.StringDeserializer");
    p.put("value.deserializer", "org.apache.kafka.common.serialization.StringDeserializer");
    p.put("group.protocol", o.get("protocol"));
    if (o.containsKey("remote")) p.put("group.remote.assignor", o.get("remote"));
    if (o.get("protocol").equals("classic")) {
      p.put("session.timeout.ms", o.get("session"));
      p.put("heartbeat.interval.ms", "1000");
      if (o.containsKey("strategy")) p.put("partition.assignment.strategy", o.get("strategy"));
    }
    KafkaConsumer<String, String> k = new KafkaConsumer<>(p);
    Thread main = Thread.currentThread();
    Runtime.getRuntime().addShutdownHook(new Thread(() -> { k.wakeup(); try { main.join(5000); } catch (Exception e) {} }));
    k.subscribe(List.of(o.get("topic")), new ConsumerRebalanceListener() {
      public void onPartitionsRevoked(Collection<TopicPartition> ps) { log(c, "REVOKED " + ps); }
      public void onPartitionsAssigned(Collection<TopicPartition> ps) { log(c, "ASSIGNED " + new TreeSet<>(ps.stream().map(TopicPartition::toString).collect(java.util.stream.Collectors.toList()))); }
    });
    String mode = o.get("mode");
    try {
      while (true) {
        ConsumerRecords<String, String> r = k.poll(Duration.ofMillis(200));
        if (r.isEmpty()) continue;
        if (mode.equals("commitFirst")) { k.commitSync(); log(c, "COMMITTED before processing; crashing"); Runtime.getRuntime().halt(1); }
        for (ConsumerRecord<String, String> x : r) {
          String id = x.value();
          if (o.containsKey("idem")) { // idempotent consumer: applied ids kept in a file (stands for the database table)
            java.nio.file.Path f = java.nio.file.Path.of(o.get("idem"));
            try { if (java.nio.file.Files.exists(f) && java.nio.file.Files.readAllLines(f).contains(id)) { log(c, "SKIP " + id + " already applied"); continue; }
                  java.nio.file.Files.writeString(f, id + System.lineSeparator(), java.nio.file.StandardOpenOption.CREATE, java.nio.file.StandardOpenOption.APPEND); } catch (java.io.IOException e) { throw new RuntimeException(e); }
          }
          log(c, "APPLY " + x.topic() + "-" + x.partition() + "@" + x.offset() + " " + id);
        }
        if (mode.equals("processFirst")) { log(c, "crashing before commit"); Runtime.getRuntime().halt(1); }
        if (!mode.equals("noCommit")) { k.commitSync(); log(c, "COMMITTED after processing"); }
      }
    } catch (org.apache.kafka.common.errors.WakeupException e) { k.close(); log(c, "LEFT group (close)"); }
  }
}
