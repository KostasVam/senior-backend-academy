package academy.verification.startup.binding;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("checkout")
public record CheckoutProperties(Duration paymentTimeout, int maxItems) {
}
