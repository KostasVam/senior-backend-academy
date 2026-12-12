package academy.verification.startup.missing;

import org.springframework.stereotype.Service;

@Service
public class CheckoutService {
    private final TaxRateClient taxRates;

    public CheckoutService(TaxRateClient taxRates) {
        this.taxRates = taxRates;
    }

    public double total(double net, String country) {
        return net * (1 + taxRates.rateFor(country));
    }
}
