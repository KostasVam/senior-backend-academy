package academy.ferry.reservations;

import java.net.URI;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * The reservation API.
 *
 * <pre>
 * POST /reservations                 {sailingId, category, passengers}  201 HELD
 * GET  /reservations/{id}                                               200
 * POST /reservations/{id}/confirm    {paymentMethod}                    200 CONFIRMED
 * POST /reservations/{id}/cancel                                        200 CANCELLED
 * </pre>
 *
 * Refusals return {@code {"reason": …, "message": …}} with the status chosen in {@link #status}.
 */
@RestController
class ReservationController {

    private final ReservationService reservations;

    ReservationController(ReservationService reservations) {
        this.reservations = reservations;
    }

    record ConfirmRequest(String paymentMethod) {}

    @PostMapping("/reservations")
    ResponseEntity<Reservation> hold(@RequestBody HoldRequest request) {
        Reservation r = reservations.hold(request);
        return ResponseEntity.created(URI.create("/reservations/" + r.id())).body(r);
    }

    @GetMapping("/reservations/{id}")
    Reservation get(@PathVariable UUID id) {
        return reservations.find(id);
    }

    @PostMapping("/reservations/{id}/confirm")
    Reservation confirm(@PathVariable UUID id, @RequestBody ConfirmRequest request) {
        return reservations.confirm(id, request.paymentMethod());
    }

    @PostMapping("/reservations/{id}/cancel")
    Reservation cancel(@PathVariable UUID id) {
        return reservations.cancel(id);
    }

    @ExceptionHandler(ReservationException.class)
    ResponseEntity<Map<String, String>> refused(ReservationException e) {
        return ResponseEntity.status(status(e.reason())).body(Map.of("reason", e.reason().name(), "message", e.getMessage()));
    }

    static HttpStatus status(ReservationException.Reason reason) {
        return switch (reason) {
            case INVALID_REQUEST -> HttpStatus.BAD_REQUEST;
            case NOT_FOUND -> HttpStatus.NOT_FOUND;
            case SOLD_OUT, SAILING_CLOSED, INVALID_TRANSITION -> HttpStatus.CONFLICT;
            case EXPIRED -> HttpStatus.GONE;
            case PAYMENT_DECLINED -> HttpStatus.PAYMENT_REQUIRED;
        };
    }
}
