package academy.ferry.payments;

/** The outcome of a charge: approved with a charge id, or declined (then {@code chargeId} is null). */
public record PaymentResult(boolean approved, String chargeId, String declineReason) {

    public static PaymentResult approved(String chargeId) {
        return new PaymentResult(true, chargeId, null);
    }

    public static PaymentResult declined(String reason) {
        return new PaymentResult(false, null, reason);
    }
}
