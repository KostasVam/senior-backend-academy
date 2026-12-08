# Park events during a broker outage

The relay parks a row after `maxAttempts` failures of any kind. When the broker is down for longer
than `maxAttempts` rounds, it parks a perfectly valid event, then the next one, and so on: each
needs an operator, and the order of those orders' events is lost. In the first version of the
reference this is exactly what happened in the broker-outage experiment: two events were parked
during a 40-second outage, and two customers ended up with fewer points. An unavailable broker
is a reason to wait, not to give up; only failures that retrying cannot fix should count.

Rejected by `RelayTest.neverParksAnEventWhileTheBrokerIsUnavailable` and
`RelayTest.deliversAfterTheBrokerWasUnavailable`.
