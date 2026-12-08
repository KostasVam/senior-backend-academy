package academy.equipment;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * The equipment API: one deployable application in three layers. {@code web} speaks HTTP and
 * JSON, {@code service} owns transactions and business rules, {@code persistence} maps tables.
 * Dependencies point inwards: web uses service, service uses persistence, never the reverse.
 */
@SpringBootApplication
public class EquipmentApplication {

    public static void main(String[] args) {
        SpringApplication.run(EquipmentApplication.class, args);
    }
}
