package academy.pipeline.outbox;

import academy.pipeline.events.OrderEvent;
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
     */
    // MISTAKE: the outbox row is written in a transaction of its own, committed at once,
    // whatever happens to the caller's transaction.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void append(OrderEvent event) {
        jdbc.sql("insert into outbox (event_id, aggregate_id, event_type, payload) values (:id, :key, :type, :payload)")
                .param("id", event.eventId())
                .param("key", event.key())
                .param("type", event.type().name())
                .param("payload", event.toJson())
                .update();
    }
}
