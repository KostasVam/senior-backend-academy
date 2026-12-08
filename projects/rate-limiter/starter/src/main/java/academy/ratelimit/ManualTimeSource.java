package academy.ratelimit;

import java.time.Duration;
import java.util.OptionalLong;
import java.util.concurrent.atomic.AtomicLong;

/** A clock that only moves when told to. Thread-safe. */
public final class ManualTimeSource implements TimeSource {

    private final AtomicLong now;

    public ManualTimeSource(long startMillis) {
        this.now = new AtomicLong(startMillis);
    }

    @Override
    public OptionalLong nowMillis() {
        return OptionalLong.of(now.get());
    }

    public void advance(Duration d) {
        now.addAndGet(d.toMillis());
    }

    public void set(long millis) {
        now.set(millis);
    }
}
