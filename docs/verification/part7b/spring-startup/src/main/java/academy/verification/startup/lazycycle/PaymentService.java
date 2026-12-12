package academy.verification.startup.lazycycle;

import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;

@Service
public class PaymentService {
    private final OrderService orders;

    public PaymentService(@Lazy OrderService orders) {
        this.orders = orders;
    }

    public String charge(String orderId) {
        orders.markPaid(orderId);
        return "charged " + orderId;
    }

    public String ordersClass() {
        return orders.getClass().getName();
    }
}
