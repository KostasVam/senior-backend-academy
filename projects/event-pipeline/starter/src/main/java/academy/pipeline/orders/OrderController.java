package academy.pipeline.orders;

import academy.pipeline.status.PipelineStatus;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** A small HTTP interface for the experiments: place and cancel orders, read the status. */
@RestController
public class OrderController {

    public record NewOrder(String customerId, String customerEmail, long amountCents) {}

    private final OrderService orders;
    private final PipelineStatus status;

    public OrderController(OrderService orders, PipelineStatus status) {
        this.orders = orders;
        this.status = status;
    }

    @PostMapping("/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, UUID> place(@RequestBody NewOrder order) {
        return Map.of("orderId", orders.placeOrder(order.customerId(), order.customerEmail(), order.amountCents()));
    }

    @PostMapping("/orders/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable UUID id) {
        orders.cancelOrder(id);
    }

    @GetMapping("/pipeline/status")
    public PipelineStatus.Snapshot status() {
        return status.snapshot();
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> badRequest(IllegalArgumentException e) {
        return Map.of("error", String.valueOf(e.getMessage()));
    }

    @ExceptionHandler(IllegalStateException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Map<String, String> conflict(IllegalStateException e) {
        return Map.of("error", String.valueOf(e.getMessage()));
    }
}
