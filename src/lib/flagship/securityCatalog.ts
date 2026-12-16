export const boundaryPlanes = [
  {
    code: "PLANE A · EDGE & SESSION",
    label: "Workspace isolation",
    ringIndex: 0,
    summary: "Protected workspace requests are scoped to an authenticated session and workspace membership.",
    enforcement: "Workspace-scoped handlers resolve the selected organization and check the caller’s membership before accessing its records.",
  },
  {
    code: "PLANE B · DATABASE",
    label: "Database access boundaries",
    ringIndex: 1,
    summary: "Row-level security policies isolate tenant data directly inside Supabase PostgreSQL.",
    enforcement: "Row policies provide a database enforcement layer for covered workspace records, in addition to application checks.",
  },
  {
    code: "PLANE C · CREDENTIALS",
    label: "Credential protection",
    ringIndex: 2,
    summary: "Google Calendar, Outlook, and channel secrets are stored encrypted outside model prompts.",
    enforcement: "AES-256-GCM encrypted credentials are decrypted only inside server-side integration adapters.",
  },
  {
    code: "PLANE D · RUNTIME CONTROL",
    label: "Human oversight",
    ringIndex: 3,
    summary: "Operators can pause AI automation per thread and reply manually without interruption.",
    enforcement: "Manual takeover changes who responds to a thread while keeping its conversation history available.",
  },
  {
    code: "PLANE E · GOVERNANCE",
    label: "Audit & Data Portability",
    ringIndex: 4,
    summary: "Action telemetry, self-serve GDPR export/erasure, and signed Meta data deletion callbacks.",
    enforcement: "Eligible exports and account erasure use the available privacy controls, subject to the applicable permissions and retention policies.",
  },
] as const;

