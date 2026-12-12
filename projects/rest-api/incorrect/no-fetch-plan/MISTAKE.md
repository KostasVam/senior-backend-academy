# The list has no fetch plan

The list query has no entity graph (and no join fetch), so each item's category is a lazy
proxy. When the service maps the page to DTOs, every distinct category not yet in the
persistence context costs one more query. With the three categories of this project that is up
to three extra queries a page; with a relation to many distinct rows it is up to one per item.
Every functional test still passes, because the answer is the same. Only a count of the
statements sees the difference, which is why the count is asserted in a test.

Rejected by `QueryCountTest.aPageCostsAFixedNumberOfQueriesWhateverItHolds`.
