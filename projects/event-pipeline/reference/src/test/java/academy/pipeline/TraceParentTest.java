package academy.pipeline;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import academy.pipeline.tracing.TraceParent;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Acceptance criterion ac-trace-context: the traceparent header, parsed by hand. No containers. */
class TraceParentTest {

    static final String TRACE = "4bf92f3577b34da6a3ce929d0e0e4736";
    static final String PARENT = "00f067aa0ba902b7";

    @Test
    void parsesAValidTraceparent() {
        TraceParent p = TraceParent.parse("00-" + TRACE + "-" + PARENT + "-01").orElseThrow();
        assertEquals(TRACE, p.traceId());
        assertEquals(PARENT, p.parentId());
        assertEquals("01", p.flags());
        assertEquals("00-" + TRACE + "-" + PARENT + "-01", p.header());
        // A higher version is read as version 00, and its unknown fields are ignored.
        TraceParent future = TraceParent.parse("cc-" + TRACE + "-" + PARENT + "-01-what-the-future-holds").orElseThrow();
        assertEquals(TRACE, future.traceId());
        assertEquals("00-" + TRACE + "-" + PARENT + "-01", future.header());
        assertEquals("01", TraceParent.parse("cc-" + TRACE + "-" + PARENT + "-ff").orElseThrow().flags(),
                "a higher version's flags other than sampled are not understood, so not passed on");
    }

    @Test
    void rejectsAMissingOrInvalidTraceparent() {
        String[] invalid = {
            null,
            "",
            "garbage",
            "00-" + TRACE + "-" + PARENT, // no flags
            "00-" + TRACE.toUpperCase() + "-" + PARENT + "-01", // uppercase hex
            "00-" + "0".repeat(32) + "-" + PARENT + "-01", // all-zero trace-id
            "00-" + TRACE + "-" + "0".repeat(16) + "-01", // all-zero parent-id
            "ff-" + TRACE + "-" + PARENT + "-01", // forbidden version
            "0g-" + TRACE + "-" + PARENT + "-01", // version not hex
            "00-" + TRACE + "-" + PARENT + "-01-extra", // version 00 has exactly four fields
            "cc-" + TRACE + "-" + PARENT + "-01x", // a higher version continues with a dash
            "00-" + TRACE.substring(1) + "x-" + PARENT + "-01", // not hex
            "00_" + TRACE + "_" + PARENT + "_01", // wrong separators
        };
        for (String header : invalid) {
            assertEquals(Optional.empty(), TraceParent.parse(header), String.valueOf(header));
        }
    }

    @Test
    void aChildKeepsTheTraceIdAndGetsANewParentId() {
        TraceParent parent = TraceParent.parse("00-" + TRACE + "-" + PARENT + "-01").orElseThrow();
        TraceParent child = parent.child();
        assertEquals(TRACE, child.traceId());
        assertNotEquals(PARENT, child.parentId());
        assertTrue(child.parentId().matches("[0-9a-f]{16}"), child.parentId());
        assertEquals("01", child.flags(), "the sampled flag is kept");
        assertEquals("00", TraceParent.parse("00-" + TRACE + "-" + PARENT + "-fe").orElseThrow().child().flags(),
                "flags this code does not know are set to zero");
    }

    @Test
    void aNewTraceHasValidRandomIds() {
        TraceParent a = TraceParent.newTrace();
        TraceParent b = TraceParent.newTrace();
        assertEquals(Optional.of(a), TraceParent.parse(a.header()), "a new trace is a valid header");
        assertNotEquals(a.traceId(), b.traceId());
        assertNotEquals(a.parentId(), b.parentId());
    }
}
