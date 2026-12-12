package academy.verification.startup.fieldcycle;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class OrderService {
    @Autowired
    private PaymentService payments;

    public String place(String orderId) {
        return payments.charge(orderId);
    }

    public void markPaid(String orderId) {
    }
}
