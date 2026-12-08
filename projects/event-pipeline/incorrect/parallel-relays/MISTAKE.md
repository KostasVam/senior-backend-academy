# Several relays sharing the outbox

Each relay locks the rows it reads with `FOR UPDATE SKIP LOCKED`, so several instances can relay
at once without publishing the same row twice. But a second relay takes the rows the first one
has not locked, which are the later ones, and can publish them first: an order's cancellation
overtakes its placement. Parallel relays keep per-key order only if they split the work by key
(for example by partition); otherwise one relay at a time.

Rejected by `RelayTest.twoRelaysNeverPublishOutOfOrder`.
