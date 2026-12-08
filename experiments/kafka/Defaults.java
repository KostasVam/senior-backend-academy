// Print client defaults. Compile on the host, run in the container: java -cp "/opt/kafka/libs/*:/tmp/cls" Defaults
import org.apache.kafka.clients.consumer.ConsumerConfig;
public class Defaults {
  public static void main(String[] a) {
    var d = ConsumerConfig.configDef().defaultValues();
    for (String k : new String[] {"group.protocol", "partition.assignment.strategy", "session.timeout.ms", "heartbeat.interval.ms", "max.poll.interval.ms", "enable.auto.commit", "auto.offset.reset"})
      System.out.println(k + " = " + d.get(k));
    var p = org.apache.kafka.clients.producer.ProducerConfig.configDef().defaultValues();
    for (String k : new String[] {"enable.idempotence", "acks", "retries", "delivery.timeout.ms", "max.in.flight.requests.per.connection"})
      System.out.println("producer " + k + " = " + p.get(k));
  }
}
