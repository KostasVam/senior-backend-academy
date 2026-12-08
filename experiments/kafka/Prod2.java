// Send one record "m2" through the proxy on 19092. Args: topic idempotence(true|false)
import java.util.*;
import org.apache.kafka.clients.producer.*;

public class Prod2 {
  public static void main(String[] a) throws Exception {
    Properties p = new Properties();
    p.put("bootstrap.servers", "localhost:19092");
    p.put("key.serializer", "org.apache.kafka.common.serialization.StringSerializer");
    p.put("value.serializer", "org.apache.kafka.common.serialization.StringSerializer");
    p.put("enable.idempotence", a[1]);
    p.put("acks", "all");
    p.put("request.timeout.ms", "3000");
    p.put("delivery.timeout.ms", "30000");
    try (KafkaProducer<String, String> k = new KafkaProducer<>(p)) {
      RecordMetadata m = k.send(new ProducerRecord<>(a[0], 0, null, "m2")).get();
      System.out.println("send() finally succeeded: partition " + m.partition() + " offset " + m.offset() + " (idempotence=" + a[1] + ")");
    }
  }
}
