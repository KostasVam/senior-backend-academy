package academy.verification.startup.lazycycle;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;

/** Scenario 3: the constructor cycle of scenario 1 with @Lazy on one parameter. */
@SpringBootApplication
public class LazyCycleApplication {
    public static void main(String[] args) {
        ConfigurableApplicationContext ctx = SpringApplication.run(LazyCycleApplication.class, args);
        PaymentService payments = ctx.getBean(PaymentService.class);
        System.out.println("STARTED: injected OrderService is a " + payments.ordersClass());
        System.out.println("STARTED: " + ctx.getBean(OrderService.class).place("order-7"));
        ctx.close();
    }
}
