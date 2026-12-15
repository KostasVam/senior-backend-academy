package academy.ferry;

import academy.ferry.payments.PaymentGateway;
import academy.ferry.payments.SimulatedPaymentGateway;
import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * The clock and the payment provider. Every time the platform reads comes from this clock, so the
 * tests can move time forward instead of waiting; they register their own clock and a payment
 * gateway they can pause, which replace these.
 */
@Configuration(proxyBeanMethods = false)
class FerryConfig {

    @Bean
    @ConditionalOnMissingBean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    @ConditionalOnMissingBean
    PaymentGateway paymentGateway() {
        return new SimulatedPaymentGateway();
    }
}
