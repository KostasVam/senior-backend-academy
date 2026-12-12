package academy.verification.startup.lazycycle;

import org.springframework.stereotype.Service;

@Service
public class OrderService {
    private final PaymentService payments;

    public OrderService(PaymentService payments) {
        this.payments = payments;
    }

    public String place(String orderId) {
        return payments.charge(orderId);
    }

    public void markPaid(String orderId) {
    }
}
