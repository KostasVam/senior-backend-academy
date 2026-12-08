package academy.ratelimit;

/**
 * The answer to one request for permits.
 *
 * @param allowed whether the request may proceed
 * @param remaining whole tokens left in the bucket after this decision; -1 when unknown (degraded)
 * @param retryAfterMillis when denied by the bucket: the wait until enough tokens will be there,
 *     if nobody else takes them first; 0 when allowed or degraded
 * @param degraded true when the store could not be reached and the failure policy decided
 */
public record Decision(boolean allowed, long remaining, long retryAfterMillis, boolean degraded) {

    public static Decision degraded(boolean allowed) {
        return new Decision(allowed, -1, 0, true);
    }
}
