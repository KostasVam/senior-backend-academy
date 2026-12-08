# Delegates recency to LinkedHashMap

`LinkedHashMap` with access order and `removeEldestEntry` behaves as an LRU cache, and every
behaviour test passes. It is a fine choice in production code. In this project it hides the
mechanism the project is about (the index and the recency list kept in step by hand), so the
design rule rejects it.

Rejected by `DesignRulesTest.doesNotUseLinkedHashMap`.
