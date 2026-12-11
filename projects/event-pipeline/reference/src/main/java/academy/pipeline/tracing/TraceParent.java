package academy.pipeline.tracing;

import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Optional;

/**
 * A W3C Trace Context {@code traceparent} value (https://www.w3.org/TR/trace-context/), version
 * 00: {@code 00-<trace-id>-<parent-id>-<trace-flags>}, for example
 * {@code 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01}.
 *
 * <p>This is trace-context propagation only: ids are created, parsed and passed on, but nothing is
 * recorded, timed, exported or sampled anywhere. {@code parentId} is the id of the hop that sent
 * the value (what a tracer would record as its span id); a receiver that does work of its own
 * gives itself a new one with {@link #child()}. The sampled flag is passed on as received
 * although nothing records anything: the specification asks a participant that makes a definite
 * recording decision to reflect it there, and this code makes none.
 */
public record TraceParent(String traceId, String parentId, String flags) {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final HexFormat HEX = HexFormat.of(); // lowercase
    private static final String ZERO_TRACE = "0".repeat(32);
    private static final String ZERO_PARENT = "0".repeat(16);

    public TraceParent {
        if (!lowerHex(traceId, 32) || traceId.equals(ZERO_TRACE)) {
            throw new IllegalArgumentException("invalid trace-id: " + traceId);
        }
        if (!lowerHex(parentId, 16) || parentId.equals(ZERO_PARENT)) {
            throw new IllegalArgumentException("invalid parent-id: " + parentId);
        }
        if (!lowerHex(flags, 2)) {
            throw new IllegalArgumentException("invalid trace-flags: " + flags);
        }
    }

    /**
     * Parses a received header. Empty when it is missing or invalid: the caller then starts a new
     * trace, it never fails the request or the message because of this header.
     *
     * <p>Rules from the specification: every field is lowercase hex; version {@code ff} is
     * forbidden; an all-zero trace-id or parent-id is invalid; version 00 is exactly 55
     * characters. A higher version is read as version 00 when it is at least 55 characters and
     * anything after the flags starts with a dash; its unknown fields are ignored, and so are its
     * flags other than sampled. Surrounding whitespace is removed first (HTTP already removes it;
     * the specification does not mention it).
     */
    public static Optional<TraceParent> parse(String header) {
        if (header == null) {
            return Optional.empty();
        }
        String h = header.strip();
        if (h.length() < 55 || h.charAt(2) != '-' || h.charAt(35) != '-' || h.charAt(52) != '-') {
            return Optional.empty();
        }
        String version = h.substring(0, 2);
        if (!lowerHex(version, 2) || version.equals("ff")) {
            return Optional.empty();
        }
        if (version.equals("00") ? h.length() != 55 : h.length() > 55 && h.charAt(55) != '-') {
            return Optional.empty();
        }
        String traceId = h.substring(3, 35);
        String parentId = h.substring(36, 52);
        String flags = h.substring(53, 55);
        if (!lowerHex(flags, 2)) {
            return Optional.empty();
        }
        if (!version.equals("00")) {
            flags = (Integer.parseInt(flags, 16) & 0x01) == 1 ? "01" : "00";
        }
        if (!lowerHex(traceId, 32) || traceId.equals(ZERO_TRACE)
                || !lowerHex(parentId, 16) || parentId.equals(ZERO_PARENT)) {
            return Optional.empty();
        }
        return Optional.of(new TraceParent(traceId, parentId, flags));
    }

    /** A new trace: random trace-id and parent-id, flags 00 (nothing is recorded, so not "sampled"). */
    public static TraceParent newTrace() {
        String traceId;
        do {
            traceId = randomHex(16);
        } while (traceId.equals(ZERO_TRACE));
        return new TraceParent(traceId, newSpanId(), "00");
    }

    /**
     * The context of an operation that this one caused: the same trace-id, a new parent-id (this
     * operation's own id). Only the sampled flag (bit 0) is kept; the specification asks for
     * flags this code does not understand to be set to zero.
     */
    public TraceParent child() {
        int sampled = Integer.parseInt(flags, 16) & 0x01;
        String id;
        do {
            id = newSpanId();
        } while (id.equals(parentId));
        return new TraceParent(traceId, id, sampled == 1 ? "01" : "00");
    }

    /**
     * The header value, always version 00. Flags are as parsed: a version-00 value received with
     * reserved bits set keeps them until {@link #child()} clears them.
     */
    public String header() {
        return "00-" + traceId + "-" + parentId + "-" + flags;
    }

    private static String newSpanId() {
        String id;
        do {
            id = randomHex(8);
        } while (id.equals(ZERO_PARENT));
        return id;
    }

    private static String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        RANDOM.nextBytes(b);
        return HEX.formatHex(b);
    }

    private static boolean lowerHex(String s, int length) {
        if (s == null || s.length() != length) {
            return false;
        }
        for (int i = 0; i < length; i++) {
            char c = s.charAt(i);
            if (!(c >= '0' && c <= '9' || c >= 'a' && c <= 'f')) {
                return false;
            }
        }
        return true;
    }
}
