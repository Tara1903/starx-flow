---
name: starx-diagnostics
description: Inspect StarX Flow business health, integration readiness, usage limits, and authorized Connect capabilities without mutating data.
---
1. Call `get_authorized_capabilities`, `get_business_health`, `list_supported_integrations`, and `get_usage_summary`.
2. Report honest status axes (distinguishing live channels, `requires_meta_app_review`, and `requires_provider_app_setup`).
3. Check `list_pending_approvals` and report any blocked/paused scopes transparently.
