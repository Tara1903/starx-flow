# Durable approval verification

A single ledger insert persists the scoped approval and a bounded AES-GCM envelope. The envelope binds workspace, action, requester, plan, optional agent and scoped conversation context. Approval expires after 24 hours. Review removes the ciphertext and atomically reserves the dispatch. It requires active reviewer and requester memberships, validates the current schema and risk, checks current entitlement and agent permissions and rejects a cancelled plan, human takeover or an altered snapshot. Consent-required actions remain ineligible when current consent cannot be verified.

The existing plan control API verifies that the action belongs to its plan. The workspace admin API lists pending or uncertain actions, retrieves one expiring proposal by action ID, and submits review or reconciliation. Pending parameters are excluded from overview and list responses. Existing process-memory-only requests cannot be recovered into a valid encrypted snapshot.

PostgreSQL fixtures verified digest envelope integrity, expiry, duplicate review, workspace isolation and caller grants. A proposing process exited. Two fresh reviewers competed and only one produced a simulated provider effect. The result became durably uncertain when the fixture withheld a definitive receipt. [TCP execution evidence](evidence/postgres-replay-and-approvals.txt)
