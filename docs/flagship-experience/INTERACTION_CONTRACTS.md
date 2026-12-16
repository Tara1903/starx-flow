# StarX Flow — Interaction & State Contracts

## 1. Shared `DemoBusinessContext` Contract
- **Provider Scope:** Wraps public application views in `src/components/flagship/DemoBusinessContext.tsx` (deterministic client state, zero Supabase/API writes, zero paid inference).
- **State Fields:**
  - `industryId`: `'beauty-salons' | 'dental-clinics' | 'gyms-fitness' | 'real-estate' | string` (all `19` categories / `153` types mapped cleanly to deterministic profiles, defaulting cleanly to a salon/studio preset)
  - `channel`: `'web_chat' | 'email' | 'whatsapp' | 'instagram' | 'messenger'` (Meta channels include `pendingMetaApproval: true` flag and never simulate connected live OAuth)
  - `objective`: `'inquiries' | 'appointments' | 'crm' | 'followups' | 'orders_tasks' | 'coordination'`
  - `workflowStage`: number (`0..N`)
  - `activeModule`: `'overview' | 'inbox' | 'ai-workforce' | 'crm' | 'calendar' | 'automation' | 'orders-tasks' | 'analytics'`
  - `humanTakeover`: boolean
  - `resetDemo()`: restores deterministic initial state immediately
- **Synchronized Consumers:** Scene 04 Energy Fibres inquiry message, Scene 05 Command Centre preview, Scene 06 Business Configurator, Scene 07 Human Takeover, Scene 08 Product Lab, Scene 09 Industry Scenario Theatre, and `/industries` Workbench.

## 2. Accessibility & Input Contracts
- **Scroll Preservation:** Native browser wheel/touch/scrollbar preserved across all pages (`scroll-behavior: auto` on `.bp-home`, zero forced wheel hijacking, zero scroll locks).
- **Keyboard & Focus:** Every dropdown, tablist, modal/detail panel, scenario control, and chapter nav link supports `Tab`, Arrow navigation (`Home`/`End`/`Left`/`Right` on tabs), `Enter`/`Space`, and `Escape` (restoring trigger focus).
- **Touch & Reduced Motion:** `>= 44×44px` interactive hit targets; explicit tap controls mirror hover explanations; `prefers-reduced-motion` and no-WebGL render complete non-3D equivalents with full interactive tabs, scenarios, configurator, and mobile captures.
