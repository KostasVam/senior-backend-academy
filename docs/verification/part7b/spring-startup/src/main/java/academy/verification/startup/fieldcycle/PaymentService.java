package academy.verification.startup.fieldcycle;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class PaymentService {
    @Autowired
    private OrderService orders;

    public String charge(String orderId) {
        orders.markPaid(orderId);
        return "charged " + orderId;
    }
}
