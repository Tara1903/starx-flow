# StarX Connect V1 — Marketplace Requirements & Asset Inventory (M01–M02)

## 1. Shared Brand & Listing Assets Required (`M23`)
- App Name: `StarX Flow`
- Short Description: `Connect AI assistants to StarX Flow CRM, appointments, AI receptionist, workflows, and digital employees.`
- Category: `Business Operations / Productivity / CRM`
- Official Icons: Export PNG icons (`128×128`, `256×256`, `512×512`, `1024×1024`) from existing `public/brand/starx-mark.svg` (currently missing PNG icons!).
- Legal & Support URLs:
  - Privacy: `https://starx-flow.runs-on.dev/privacy` *(update disclosure for third-party OAuth AI host retention boundaries!)*
  - Terms: `https://starx-flow.runs-on.dev/terms`
  - Docs: `https://starx-flow.runs-on.dev/docs/connect` *(to create in M22)*
  - Support: `https://starx-flow.runs-on.dev/support` *(to create in M22; backed by `business.starxflow@gmail.com`)*
- Reviewer Instructions & Synthetic Credentials: Provided only via private portal fields during M27 — NEVER committed in Git!
- Honesty Rule: Zero fabricated ratings, customer counts, testimonials, or revenue claims.

## 2. Channel-by-Channel Requirements

| Channel | Package Format | Required Verification | Cost | Zero-Cost Strategy (`₹0`) |
|---|---|---|---|---|
| **OpenAI Universal Directory (ChatGPT + Codex)** | `.zip`: `plugin.json`, `mcp.json`, `skills/`, `assets/` | OpenAI individual/business identity verification + `api.apps.write` | `$0` | Build & validate `.zip`; stop for owner ID verification & submission |
| **Google Antigravity Partner Catalog** | GitHub repo: `plugin.json`, `skills/`, `README.md`, `INSTALL.md` | `agy plugin validate --strict` + publisher portal intake | `$0` | Validate locally; stop for founder intake approval |
| **Anthropic Claude Directory (`claude.ai/directory/manage`)** | GitHub repo: `.claude-plugin/plugin.json`, `skills/` | `claude plugin validate` + **paid Claude plan (Pro/Team/Ent)** | **Paid plan required** | Build & validate package; **STOP — do NOT purchase paid plan!** |
| **Official MCP Registry (`registry.modelcontextprotocol.io`)** | `server.json` (`remotes: streamable-http`) | GitHub OAuth/OIDC (`io.github.tara1903/starx-flow`) OR DNS (`dev.runs-on.starx-flow/connect`) | `$0` | Prepare `server.json` + workflow; publish only after M27 founder auth |
| **VS Code / Copilot** | `.vscode/mcp.json` + MCP Registry (`@mcp`) | Covered by official MCP Registry verification | `$0` | Skip unnecessary dedicated extension |
| **Cursor / Windsurf** | JSON config snippets + MCP Registry / `mcp.so` | Community moderation | `$0` | Deliver copyable docs & snippets |
| **npm (`@starx-flow/sdk`)** | Built ESM/CJS + `.d.ts` tarball | npm org/user namespace ownership | `$0` | Build & pack locally; publish only after owner approval |

## 3. 12-Stage Publication Taxonomy
1. Requirements verified · 2. Implementation complete · 3. Package built · 4. Package validated · 5. Private testing complete · 6. Publisher verified · 7. Ready for submission · 8. Submitted · 9. Under review · 10. Approved · 11. Published · 12. Maintenance active.
*(Never report Stage 7 as Stage 11!)*
