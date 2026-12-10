# Alert on every reading outside the range

Every stored reading outside its threshold raises an alert, whatever its quality flag and however
late it arrived. A SUSPECT reading is one the device itself does not trust, and a reading that
arrives ten minutes after it was measured is history, not something to act on now: alerting on
them pages people for noise and for situations that are already over. The policy here is that
only GOOD, on-time readings alert; the others are stored and can be queried.

Rejected by `test_processor.test_threshold_alerts_fire_once_for_good_readings_outside_the_range` and
`test_processor.test_a_late_event_is_stored_flagged_and_raises_no_alert`.
