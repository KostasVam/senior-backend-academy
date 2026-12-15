package academy.ferry.payments;

/**
 * A payment provider. The project uses only {@link SimulatedPaymentGateway}; no real provider is
 * integrated and no real card data is handled.
 */
public interface PaymentGateway {

    /**
     * Charges {@code amountCents} to a payment method.
     *
     * <p>Idempotent by {@code key}: a second call with the key of an approved charge charges
     * nothing more and returns the first result, as a provider's idempotency keys do. Choosing the
     * key is your decision, and it decides whether a retried confirmation can charge twice.
     *
     * @param key the idempotency key
     * @param amountCents the amount, in cents
     * @param paymentMethod a simulated payment method, for example {@code pm-card-ok}
     */
    PaymentResult charge(String key, long amountCents, String paymentMethod);
}
