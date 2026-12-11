package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.loyalty.LoyaltyListener;
import academy.pipeline.loyalty.LoyaltyProcessor;
import academy.pipeline.tracing.CorrelationFilter;
import academy.pipeline.tracing.LogContext;
import academy.pipeline.tracing.TraceParent;
import jakarta.servlet.FilterChain;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

/**
 * Acceptance criteria ac-correlation and ac-trace-context: the context in the MDC, and that the
 * listener and the HTTP filter leave nothing behind on their thread. No containers.
 */
class LogContextTest {

    @AfterEach
    void clear() {
        MDC.clear();
    }

    @Test
    void keepsAReceivedCorrelationIdAndRestoresTheMdcOnClose() {
        MDC.put("unrelated", "kept");
        try (LogContext.Scope scope = LogContext.open("order-request-42", null)) {
            assertEquals("order-request-42", MDC.get(LogContext.CORRELATION_ID));
            assertTrue(MDC.get(LogContext.TRACE_ID).matches("[0-9a-f]{32}"));
            assertTrue(MDC.get(LogContext.SPAN_ID).matches("[0-9a-f]{16}"));
            assertEquals("00-" + MDC.get(LogContext.TRACE_ID) + "-" + MDC.get(LogContext.SPAN_ID) + "-00",
                    LogContext.currentTraceparent().orElseThrow());
        }
        assertEquals(Map.of("unrelated", "kept"), MDC.getCopyOfContextMap(), "only what was there before");
        MDC.clear();
        try (LogContext.Scope scope = LogContext.open("x", null)) {
            assertEquals("x", MDC.get(LogContext.CORRELATION_ID));
        }
        assertNull(MDC.get(LogContext.CORRELATION_ID), "nothing left on the thread");
        assertTrue(LogContext.correlationId().isEmpty());
        assertTrue(LogContext.currentTraceparent().isEmpty());
    }

    @Test
    void replacesAMissingOrUnsafeCorrelationId() {
        for (String received : new String[] {null, "", "has space", "line\nbreak", "x".repeat(65), "{\"json\":1}"}) {
            try (LogContext.Scope scope = LogContext.open(received, null)) {
                String id = MDC.get(LogContext.CORRELATION_ID);
                assertNotEquals(received, id);
                assertTrue(LogContext.isSafe(id), id);
            }
        }
    }

    @Test
    void forwardsTheTracestateOnlyWithAValidTraceparent() {
        String parent = TraceParent.newTrace().header();
        String state = "congo=t61rcWkgMzE,rojo=00f067aa0ba902b7";
        try (LogContext.Scope scope = LogContext.open(null, parent, state)) {
            assertEquals(state, LogContext.currentTracestate().orElseThrow(), "forwarded unchanged");
        }
        assertTrue(LogContext.currentTracestate().isEmpty(), "restored on close");
        try (LogContext.Scope scope = LogContext.open(null, "invalid", state)) {
            assertTrue(LogContext.currentTracestate().isEmpty(), "a new trace drops the old tracestate");
        }
        String big = "big=" + "x".repeat(200);
        String many = String.join(",", IntStream.range(0, 40).mapToObj(i -> "k" + i + "=" + "v".repeat(10)).toList());
        String input = many + "," + big;
        String shortened = LogContext.tracestateToForward(input);
        assertTrue(shortened.length() <= 512, "at most 512 characters");
        assertTrue(Set.of(input.split(",")).containsAll(List.of(shortened.split(","))), "only whole entries survive: " + shortened);
        assertTrue(shortened.startsWith("k0=") && !shortened.contains("big="), "the long entry first, then from the end: " + shortened);
        assertNull(LogContext.tracestateToForward("a=b\r\nX-Injected: 1"), "not printable ASCII: not forwarded");
    }

    @Test
    void theListenerRestoresTheMdcAfterEachRecord() {
        Map<String, String> seen = new HashMap<>();
        LoyaltyProcessor processor = new LoyaltyProcessor(null, null) {
            @Override
            public boolean apply(String payload) {
                seen.putAll(MDC.getCopyOfContextMap() == null ? Map.of() : MDC.getCopyOfContextMap());
                seen.put("tracestate", LogContext.currentTracestate().orElse(null));
                return true;
            }
        };
        String payload = OrderEvent.placed(UUID.randomUUID(), "c-listener", 1_00).toJson();
        ConsumerRecord<String, String> record = new ConsumerRecord<>("orders", 0, 0L, "key", payload);
        record.headers().add(LogContext.CORRELATION_HEADER, "from-the-producer".getBytes(StandardCharsets.UTF_8));
        record.headers().add(LogContext.TRACEPARENT_HEADER, TraceParent.newTrace().header().getBytes(StandardCharsets.UTF_8));
        record.headers().add(LogContext.TRACESTATE_HEADER, "a=1".getBytes(StandardCharsets.UTF_8));
        record.headers().add(LogContext.TRACESTATE_HEADER, "b=2".getBytes(StandardCharsets.UTF_8));

        new LoyaltyListener(processor).onMessage(record);
        assertEquals("from-the-producer", seen.get(LogContext.CORRELATION_ID), "the record is handled in its context");
        assertEquals("a=1,b=2", seen.get("tracestate"), "every tracestate header, combined in order");
        Map<String, String> after = MDC.getCopyOfContextMap();
        assertTrue(after == null || after.isEmpty(), "nothing left on the listener's thread: " + after);
    }

    @Test
    void theFilterRestoresTheMdcAfterEachRequest() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/orders");
        request.addHeader(LogContext.HTTP_CORRELATION_HEADER, "from-the-caller");
        request.addHeader(LogContext.TRACEPARENT_HEADER, TraceParent.newTrace().header());
        request.addHeader(LogContext.TRACESTATE_HEADER, "a=1");
        request.addHeader(LogContext.TRACESTATE_HEADER, "b=2");
        MockHttpServletResponse response = new MockHttpServletResponse();
        Map<String, String> seen = new HashMap<>();
        FilterChain chain = (req, res) -> {
            seen.putAll(MDC.getCopyOfContextMap() == null ? Map.of() : MDC.getCopyOfContextMap());
            seen.put("tracestate", LogContext.currentTracestate().orElse(null));
        };

        new CorrelationFilter().doFilter(request, response, chain);
        assertEquals("from-the-caller", seen.get(LogContext.CORRELATION_ID), "the request is handled in its context");
        assertEquals("a=1,b=2", seen.get("tracestate"), "every tracestate field, combined in order (W3C 3.3)");
        assertEquals("from-the-caller", response.getHeader(LogContext.HTTP_CORRELATION_HEADER));
        Map<String, String> after = MDC.getCopyOfContextMap();
        assertTrue(after == null || after.isEmpty(), "nothing left on the request thread: " + after);
    }
}
