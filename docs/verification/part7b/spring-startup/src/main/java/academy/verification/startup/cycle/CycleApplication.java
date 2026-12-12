package academy.verification.startup.cycle;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Scenario 1: two services that need each other through their constructors. */
@SpringBootApplication
public class CycleApplication {
    public static void main(String[] args) {
        try {
            SpringApplication.run(CycleApplication.class, args);
        } catch (Throwable failure) {
            // Print the exception types of the cause chain, which the failure report does not show.
            for (Throwable c = failure; c != null; c = c.getCause()) System.out.println("cause: " + c.getClass().getName());
            System.exit(1);
        }
    }
}
