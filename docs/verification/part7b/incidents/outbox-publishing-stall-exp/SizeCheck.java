import java.nio.file.*;
import java.util.Properties;
import org.apache.kafka.clients.producer.*;

// Sends one record (12-byte key, value read from a file) with default max.request.size and prints the
// exception message, to compare the "bytes when serialized" figure between client versions.
// args: <value file> <compression.type>
public class SizeCheck {
  public static void main(String[] a) throws Exception {
    String value = new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8");
    Properties p = new Properties();
    p.put("bootstrap.servers", "localhost:9092");
    p.put("key.serializer", "org.apache.kafka.common.serialization.StringSerializer");
    p.put("value.serializer", "org.apache.kafka.common.serialization.StringSerializer");
    p.put("compression.type", a[1]);
    try (KafkaProducer<String, String> k = new KafkaProducer<>(p)) {
      System.out.println("client " + org.apache.kafka.common.utils.AppInfoParser.getVersion() + ", value " + value.length() + " bytes, compression " + a[1]);
      k.send(new ProducerRecord<>("order-events-x", "ord-90417332", value)).get();
      System.out.println("sent");
    } catch (Exception e) {
      Throwable c = e.getCause() != null ? e.getCause() : e;
      System.out.println(c.getClass().getName() + ": " + c.getMessage());
    }
  }
}
