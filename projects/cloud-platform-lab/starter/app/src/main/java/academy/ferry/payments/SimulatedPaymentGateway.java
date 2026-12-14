package academy.ferry.payments;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * A deterministic stand-in for an external payment provider. It keeps its charges in memory, on
 * "its side": a rollback of the platform's database transaction does not undo a charge, exactly as
 * with a real provider.
 *
 * <ul>
 *   <li>{@code pm-card-declined} is declined; any other non-blank method is approved.
 *   <li>Approved charges are remembered by idempotency key: the same key charges once. A declined
 *       attempt is not remembered, so the same key may be retried with another method.
 * </ul>
 *
 * <p>Simplified on purpose: no network, no timeouts, no partial captures, no refunds.
 */
public class SimulatedPaymentGateway implements PaymentGateway {

    public static final String DECLINED_METHOD = "pm-card-declined";

    private final Map<String, Charge> charges = new ConcurrentHashMap<>();
    private final AtomicLong sequence = new AtomicLong();
    private final AtomicInteger calls = new AtomicInteger();

    /** One approved charge. */
    public record Charge(String id, String key, long amountCents) {}

    @Override
    public PaymentResult charge(String key, long amountCents, String paymentMethod) {
        calls.incrementAndGet();
        if (key == null || key.isBlank()) {
            throw new IllegalArgumentException("an idempotency key is required");
        }
        if (amountCents < 0) {
            throw new IllegalArgumentException("negative amount");
        }
        if (paymentMethod == null || paymentMethod.isBlank() || DECLINED_METHOD.equals(paymentMethod)) {
            return PaymentResult.declined("card declined");
        }
        Charge charge = charges.computeIfAbsent(key, k -> new Charge("ch-" + sequence.incrementAndGet(), k, amountCents));
        return PaymentResult.approved(charge.id());
    }

    /** How many charges exist: each approved idempotency key counts once. */
    public int chargeCount() {
        return charges.size();
    }

    /** How many times {@link #charge} was called, approved, declined or repeated. */
    public int callCount() {
        return calls.get();
    }
}
