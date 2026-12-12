package academy.verification.startup.fieldcycle;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;

/** Scenario 2: the same cycle through field injection. */
@SpringBootApplication
public class FieldCycleApplication {
    public static void main(String[] args) {
        ConfigurableApplicationContext ctx = SpringApplication.run(FieldCycleApplication.class, args);
        System.out.println("STARTED: " + ctx.getBean(OrderService.class).place("order-7"));
        ctx.close();
    }
}
