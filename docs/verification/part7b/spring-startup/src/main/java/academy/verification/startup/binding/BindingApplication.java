package academy.verification.startup.binding;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.context.ConfigurableApplicationContext;

/** Scenario 5: a configuration property that cannot be converted to its declared type. */
@SpringBootApplication
@ConfigurationPropertiesScan
public class BindingApplication {
    public static void main(String[] args) {
        ConfigurableApplicationContext ctx = SpringApplication.run(BindingApplication.class, args);
        System.out.println("STARTED: " + ctx.getBean(CheckoutProperties.class));
        ctx.close();
    }
}
