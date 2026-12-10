# Cancel without returning the capacity

Cancelling a confirmed booking marks it CANCELLED but leaves `confirmed` unchanged. The seat is
counted as sold for good: the sailing goes out "sold out" with empty seats, and the counters no
longer match the bookings. The project's documented policy is that a cancellation before the
sailing closes returns the capacity, held or confirmed.

Rejected by `ReservationFlowTest.cancellingReturnsTheCapacity`.
