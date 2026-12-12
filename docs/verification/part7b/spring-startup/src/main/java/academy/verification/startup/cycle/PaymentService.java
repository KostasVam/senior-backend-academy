package academy.verification.startup.cycle;

import org.springframework.stereotype.Service;

@Service
public class PaymentService {
    private final OrderService orders;

    public PaymentService(OrderService orders) {
        this.orders = orders;
    }

    public String charge(String orderId) {
        orders.markPaid(orderId);
        return "charged " + orderId;
    }
}
