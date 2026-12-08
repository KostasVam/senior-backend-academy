package academy.lru;

/** Counters since the cache was created. A snapshot: it does not change afterwards. */
public record CacheStats(long hits, long misses, long evictions) {

    /** Hits as a fraction of lookups, or 0 when there were none. */
    public double hitRate() {
        long lookups = hits + misses;
        return lookups == 0 ? 0.0 : (double) hits / lookups;
    }
}
