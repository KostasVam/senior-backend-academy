package academy.pipeline.outbox;

import academy.pipeline.events.OrderEvent;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Appends events to the outbox table. */
@Repository
public class Outbox {

    private final JdbcClient jdbc;

    public Outbox(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Inserts the event as a PENDING row of the outbox table (see the schema in V1). It must
     * become part of the caller's transaction: decide how to make sure it never runs on its own.
     *
     * <p>Stage "operate": also store the current operation's correlation id, traceparent and
     * tracestate ({@code LogContext.correlationId()}, {@code currentTraceparent()},
     * {@code currentTracestate()}; null when there is no context) in the columns added by V2.
     */
    public void append(OrderEvent event) {
        throw new UnsupportedOperationException("TODO: append");
    }
}
