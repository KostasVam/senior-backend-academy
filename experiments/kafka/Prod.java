// Append records rec-<from>..rec-<to> to one explicit partition. Args: topic partition from to
import java.util.*;
import org.apache.kafka.clients.producer.*;

public class Prod {
  public static void main(String[] a) throws Exception {
    Properties p = new Properties();
    p.put("bootstrap.servers", "localhost:9092");
    p.put("key.serializer", "org.apache.kafka.common.serialization.StringSerializer");
    p.put("value.serializer", "org.apache.kafka.common.serialization.StringSerializer");
    try (KafkaProducer<String, String> k = new KafkaProducer<>(p)) {
      for (int i = Integer.parseInt(a[2]); i <= Integer.parseInt(a[3]); i++)
        k.send(new ProducerRecord<>(a[0], Integer.parseInt(a[1]), null, "rec-" + i)).get();
    }
  }
}
