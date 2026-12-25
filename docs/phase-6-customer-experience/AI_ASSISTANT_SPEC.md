# Global StarX Intelligence Assistant Specification (M07)

## 1. Reuse Rule (Single Engine)
Keep **`src/components/autopilot/AutopilotAssistant.tsx`** (343 LOC) backed by **`/api/autopilot/chat`** as the **sole** customer AI assistant. Never build a second chat execution engine or bypass the Unified Tool Gateway.

## 2. Mount Consolidation
- **Mount ONCE** inside `src/app/dashboard/layout.tsx` (`scope="workspace"`) — automatically covers `/dashboard`, `/dashboard/autopilot`, `/dashboard/workforce`, `/dashboard/connect`.
- Remove duplicate `<AutopilotAssistant>` inside `src/app/dashboard/autopilot/page.tsx` once inside shared layout.
- *(Note for Command awareness: remove duplicate mount in `src/app/command/autopilot/page.tsx` only if owner authorizes touching Command; otherwise leave outside Phase 6 customer scope and track.)*
- Entry point button in `DashboardTopBar` + keyboard shortcut (`⌘J` / `Ctrl+J` or palette action — avoid conflicting with `⌘K` search!).

## 3. Structured Active Context Payload
Pass bounded, authorized context (never raw secrets, cross-org IDs, or full transcripts without server check!):
```ts
export interface AssistantActiveContext {
  route: string;              // e.g. '/dashboard?section=conversations'
  module: string;             // 'overview' | 'conversations' | 'crm' | 'calendar' | ...
  selectedEntityType?: 'lead' | 'conversation' | 'appointment' | 'order' | 'task' | 'agent' | 'workflow';
  selectedEntityId?: string;  // UUID validated server-side against active organizationId!
}
```
The server (`/api/autopilot/chat`) MUST re-fetch the referenced entity scoped to `session.organizationId` + `session.role` — **never trust client-supplied record fields or permissions**.

## 4. Explicit Execution State Cards
Distinguish visibly (icon + badge + color token, never color-only!):
1. **Proposal / Draft** (`plan`, `suggested`) — zero DB side effect yet.
2. **Awaiting Approval** (`approval_required`) — clear risk label + Approve / Reject / Edit actions.
3. **Running** (`executing`) — spinner + idempotency key reference.
4. **Verified Completed** (`completed`) — receipt ID + link to modified record.
5. **Failed / Recovery Needed** (`failed`) — honest reason + Retry / Manual link (never claim success!).

## 5. Security, Quota & Isolation Rules
- Flat `1 credit/turn` interactive billing policy preserved; proactive background non-billable limits unchanged.
- Strictly workspace-scoped knowledge retrieval; zero platform telemetry, zero Vault secrets, zero Command capabilities exposed.
- Forbidden actions and Class D actions rejected server-side with `security_notice` card.
- Preserve emergency pause (`executive.autonomy_paused` / workspace pause control).
