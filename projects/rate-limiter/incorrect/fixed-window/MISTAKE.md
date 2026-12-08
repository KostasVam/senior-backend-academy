# A fixed window instead of a token bucket

Requests are counted per fixed window of one refill period. Within a window nothing is
returned, so a client that used its quota waits for the next window instead of getting
tokens back gradually; at a window boundary, it can send twice the capacity within a few
milliseconds (the end of one window and the start of the next).

Rejected by `RefillTest.refillsContinuouslyAtTheConfiguredRate`, among others.
