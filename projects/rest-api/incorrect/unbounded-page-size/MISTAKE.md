# The page size is not limited

Any page size is accepted: a client can ask for a million rows in one response, and a size of
0 reaches `PageRequest`, which throws, so the client gets 500 instead of 400.

Rejected by `PaginationTest.defaultsAndLimitsThePageSize`.
