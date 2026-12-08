package academy.ratelimit;

/** What the limiter answers when it cannot reach its store. Choose per use, and write down why. */
public enum FailurePolicy {
    /**
     * Admit the request. The protected service keeps working without limits for as long as the
     * store is down. Usual for limits that protect fairness rather than safety.
     */
    FAIL_OPEN,
    /**
     * Refuse the request. Nothing exceeds the limit, but an outage of the store becomes an
     * outage of everything behind the limiter. Usual for limits that protect money or a fragile
     * dependency (login attempts, payouts, a paid third-party API).
     */
    FAIL_CLOSED
}
