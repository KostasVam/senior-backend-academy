package academy.verification.startup.missing;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Scenario 4: a required bean whose only implementation is switched off by a condition. */
@SpringBootApplication
public class MissingBeanApplication {
    public static void main(String[] args) {
        try {
            SpringApplication.run(MissingBeanApplication.class, args);
        } catch (Throwable failure) {
            // Print the exception types of the cause chain, which the failure report does not show.
            for (Throwable c = failure; c != null; c = c.getCause()) System.out.println("cause: " + c.getClass().getName());
            System.exit(1);
        }
    }
}
