# Product architecture

The Next app verifies Supabase sessions and resolves membership before workspace operations. Public intake resolves the workspace owner and keeps guest chat isolated. Organization-scoped database operations persist appointments, invitations, usage and queue state. The native app uses authenticated API paths for dashboard data and appointment mutations. Resend receives email into a staff queue, Polar processes product subscription orders, and approved AI adapters supply context-grounded responses when configured.

[Original architecture audit](../audit/03-ARCHITECTURE-AUDIT.md) · [Staging journey](../development/STAGING-JOURNEY.md)
