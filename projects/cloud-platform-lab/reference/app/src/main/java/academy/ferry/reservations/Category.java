package academy.ferry.reservations;

/** A capacity category. Capacity is counted per category, not per physical seat or berth. */
public enum Category {
    /** A seat in a lounge. */
    SEAT,
    /** A berth in a shared cabin. */
    CABIN
}
