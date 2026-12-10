# Trust the status alone

`confirm` checks only that the status is HELD. A hold whose time is up but which the sweeper has
not reached yet (the sweeper runs every few seconds, and may be behind or down) is still HELD, so it
is charged and confirmed after its expiry. The promise "a hold lasts 15 minutes" then depends on
the sweeper's timing. The expiry time is the rule; the sweeper only tidies up after it.

Rejected by `StateMachineTest.refusesToConfirmAHoldWhoseTimeIsUp`.
