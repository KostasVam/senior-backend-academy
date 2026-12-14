# The error ratio has no value until the first error

A series exists only once something was observed with its labels. Before the first 5xx there is no error series,
so the ratio has no value at all: the dashboard shows "No data" instead of 0, and anything comparing the ratio
silently compares nothing. `or vector(0)` gives the numerator a value.
