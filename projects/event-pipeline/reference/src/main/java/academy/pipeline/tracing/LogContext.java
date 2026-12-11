package academy.pipeline.tracing;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.MDC;

/**
 * The correlation id and trace context of the unit of work running on this thread. The
 * correlation id and the trace ids are kept in the SLF4J MDC, so that every log line written
 * meanwhile carries them (see the JSON log format in application.properties); the received
 * {@code tracestate}, which is forwarded but not logged, is kept beside them.
 *
 * <p>Whoever receives work from outside opens a context: the HTTP filter for a request, the
 * Kafka listener for a record. {@link Scope#close()} restores the MDC as it was before (empty,
 * on a pool thread), which matters because threads are reused: a context left behind would
 * label the next request's lines.
 *
 * <p>Vocabulary: {@code spanId} is the parent-id this hop sends on, what a tracer would record as
 * a span id; here nothing is recorded, timed or exported.
 */
public final class LogContext {

    /** MDC keys, and so the names of the fields in the JSON log lines. */
    public static final String CORRELATION_ID = "correlationId";
    public static final String TRACE_ID = "traceId";
    public static final String SPAN_ID = "spanId";
    public static final String PARENT_SPAN_ID = "parentSpanId";
    public static final String TRACE_FLAGS = "traceFlags";

    /** Kafka record headers. */
    public static final String CORRELATION_HEADER = "correlation-id";
    public static final String TRACEPARENT_HEADER = "traceparent";
    public static final String TRACESTATE_HEADER = "tracestate";
    /** HTTP request and response header for the correlation id. */
    public static final String HTTP_CORRELATION_HEADER = "X-Correlation-Id";

    /**
     * What a received correlation id may look like; anything else is replaced, never logged. A
     * received id is a hint for joining log lines, not an identity: a caller can send any id,
     * including another request's.
     */
    private static final Pattern SAFE_ID = Pattern.compile("[A-Za-z0-9._:-]{1,64}");
    /** W3C Trace Context: vendors SHOULD propagate at least 512 characters of a combined tracestate. */
    static final int TRACESTATE_LIMIT = 512;

    private static final ThreadLocal<String> TRACESTATE = new ThreadLocal<>();

    private LogContext() {}

    /** Closes a context. Unlike AutoCloseable, throws nothing. */
    public interface Scope extends AutoCloseable {
        @Override
        void close();
    }

    /** {@link #open(String, String, String)} without a tracestate. */
    public static Scope open(String receivedCorrelationId, String receivedTraceparent) {
        return open(receivedCorrelationId, receivedTraceparent, null);
    }

    /**
     * Opens the context for work that was received with these values, any of which may be
     * missing or invalid. A missing or unsafe correlation id is replaced by a new one. A valid
     * traceparent continues its trace: this hop gets a new parent-id ({@code spanId}) and records
     * the sender's as {@code parentSpanId}; a missing or invalid one starts a new trace, and its
     * tracestate is discarded, as the specification requires.
     */
    public static Scope open(String receivedCorrelationId, String receivedTraceparent, String receivedTracestate) {
        Map<String, String> previousMdc = MDC.getCopyOfContextMap();
        String previousTracestate = TRACESTATE.get();
        String correlationId = isSafe(receivedCorrelationId) ? receivedCorrelationId : newCorrelationId();
        Optional<TraceParent> parent = TraceParent.parse(receivedTraceparent);
        TraceParent current = parent.map(TraceParent::child).orElseGet(TraceParent::newTrace);
        MDC.put(CORRELATION_ID, correlationId);
        MDC.put(TRACE_ID, current.traceId());
        MDC.put(SPAN_ID, current.parentId());
        MDC.put(TRACE_FLAGS, current.flags());
        parent.ifPresentOrElse(p -> MDC.put(PARENT_SPAN_ID, p.parentId()), () -> MDC.remove(PARENT_SPAN_ID));
        TRACESTATE.set(parent.isPresent() ? tracestateToForward(receivedTracestate) : null);
        return () -> {
            if (previousMdc == null) {
                MDC.clear();
            } else {
                MDC.setContextMap(previousMdc);
            }
            if (previousTracestate == null) {
                TRACESTATE.remove();
            } else {
                TRACESTATE.set(previousTracestate);
            }
        };
    }

    public static boolean isSafe(String correlationId) {
        return correlationId != null && SAFE_ID.matcher(correlationId).matches();
    }

    public static String newCorrelationId() {
        return UUID.randomUUID().toString();
    }

    /** The current correlation id, if a context is open on this thread. */
    public static Optional<String> correlationId() {
        return Optional.ofNullable(MDC.get(CORRELATION_ID));
    }

    /**
     * The traceparent to send with work this operation causes: its trace id and this hop's
     * parent-id. Empty if no context is open on this thread.
     */
    public static Optional<String> currentTraceparent() {
        String traceId = MDC.get(TRACE_ID);
        String spanId = MDC.get(SPAN_ID);
        String flags = MDC.get(TRACE_FLAGS);
        if (traceId == null || spanId == null || flags == null) {
            return Optional.empty();
        }
        return Optional.of("00-" + traceId + "-" + spanId + "-" + flags);
    }

    /** The received tracestate to forward unchanged with work this operation causes, if any. */
    public static Optional<String> currentTracestate() {
        return Optional.ofNullable(TRACESTATE.get());
    }

    /**
     * The tracestate to forward. This code adds no entry of its own and passes the value on
     * unchanged when it is at most 512 characters. A longer one is shortened as the
     * specification suggests: entries over 128 characters go first, then entries from the end.
     * A value with characters outside printable ASCII is not forwarded at all, so that it can
     * never break a header or a log line. The entries are not validated one by one.
     */
    public static String tracestateToForward(String received) {
        if (received == null || received.isBlank() || !received.chars().allMatch(c -> c >= 0x20 && c <= 0x7e)) {
            return null;
        }
        String value = received.strip();
        if (value.length() <= TRACESTATE_LIMIT) {
            return value;
        }
        List<String> entries = new ArrayList<>(Arrays.stream(value.split(",")).map(String::strip).filter(e -> !e.isEmpty()).toList());
        while (String.join(",", entries).length() > TRACESTATE_LIMIT && entries.stream().anyMatch(e -> e.length() > 128)) {
            for (int i = entries.size() - 1; i >= 0; i--) {
                if (entries.get(i).length() > 128) {
                    entries.remove(i);
                    break;
                }
            }
        }
        while (String.join(",", entries).length() > TRACESTATE_LIMIT) {
            entries.remove(entries.size() - 1);
        }
        return entries.isEmpty() ? null : String.join(",", entries);
    }
}
