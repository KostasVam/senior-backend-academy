package academy.pipeline.outbox;

import academy.pipeline.events.OrderEvent;
import academy.pipeline.tracing.LogContext;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Appends events to the outbox table. */
@Repository
public class Outbox {

    private final JdbcClient jdbc;

    public Outbox(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Inserts the event as a PENDING row. MANDATORY: it joins the caller's transaction and
     * refuses to run without one, so an event can never be committed apart from the business
     * change it describes.
     *
     * <p>The row also keeps the correlation id, the traceparent and the received tracestate of the
     * current operation (null without a context), because the relay publishes it later, on
     * another thread.
     */
    // MISTAKE: the outbox row is written in a transaction of its own, committed at once,
    // whatever happens to the caller's transaction.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void append(OrderEvent event) {
        jdbc.sql("""
                insert into outbox (event_id, aggregate_id, event_type, payload, correlation_id, traceparent, tracestate)
                values (:id, :key, :type, :payload, :correlation, :traceparent, :tracestate)""")
                .param("id", event.eventId())
                .param("key", event.key())
                .param("type", event.type().name())
                .param("payload", event.toJson())
                .param("correlation", LogContext.correlationId().orElse(null))
                .param("traceparent", LogContext.currentTraceparent().orElse(null))
                .param("tracestate", LogContext.currentTracestate().orElse(null))
                .update();
    }
}
