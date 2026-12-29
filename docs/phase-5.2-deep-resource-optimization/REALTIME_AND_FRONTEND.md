# Browser lifecycle

DashboardLayout initializes the inbox and subscribes once. The store scopes the channel by organization and guards late attachment by generation. It debounces events by 350 ms and polls visible conversations at 10 seconds offline and 30 seconds subscribed. Presence skips hidden documents. Teardown clears timers, listeners and channels.

The isolated Chromium fixture ran the actual store with mock auth, channel and HTTP responses for 605 seconds per page. Both initialized once. Visible yielded 20 polls, simulated hidden yielded zero and one refresh on resume. Both removed the channel. The earlier six-second cadence predicts 100 polls in 600 seconds. The observed 20 support an 80% reduction against that model for this screen. Full dashboard and native background behavior remain unmeasured.

The current global in-flight flag can suppress a new workspace fetch or allow an old response to arrive after reset. Phase 6 adds request generation and cancellation. Verify that integration with real membership changes before release. Inspect notification, search, calendar, CRM, task, order and settings workloads in the integrated build.
