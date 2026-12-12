package academy.verification.startup.missing;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "tax.client.enabled", havingValue = "true")
public class HttpTaxRateClient implements TaxRateClient {
    @Override
    public double rateFor(String country) {
        return 0.2;
    }
}
