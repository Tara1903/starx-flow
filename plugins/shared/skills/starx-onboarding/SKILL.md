---
name: starx-onboarding
description: Guide a business owner through resumable StarX Flow onboarding (profile, services, hours, FAQs, synthetic simulation, and explicit activation approval) using StarX Connect MCP tools.
---
Use this skill when the user wants to set up StarX Flow for a business (dental clinic, salon, fabrication, coaching, restaurant, etc.).

1. Call `get_platform_capabilities` and `get_subscription_plans` to present accurate current pricing and channel availability (never promise unapproved Meta channels).
2. Call `get_workspace_context` and `get_onboarding_status` to inspect existing setup state.
3. Gather business name, type, timezone, services/durations, weekly hours, and FAQs.
4. Preview with `preview_business_configuration` before persisting draft changes via `configure_business`, `configure_services`, and `set_business_hours`.
5. Run `test_business_configuration` (`simulationOnly: true`) and report any unresolved items honestly.
6. Only after explicit user confirmation, invoke `request_onboarding_activation`. Never purchase paid plans or accept legal terms on the user's behalf.
