# StarX Flow Phase 7 — Recovery State

- **Worktree:** `C:\Web Apps\starx-flow-phase7`
- **Branch:** `feat/phase-7-native-kmp`
- **Base Commit:** `9f1aadc592efb6b0af9498e040a8841b8be266b6`
- **Key Checkpoints:** `466107b` (M00) → `5033994` (D-701–D-708) → `3d865b5` (M01) → `eb94e6c` (M02–M08/M24) → `b354767` (review 1) → `f9ee89a` (security closure + DPAPI + PKCE) → `12802fd` (Room KMP 2.7.2 + DataStore) → `f230804` (StarX Liquid + `:app-ui` + Wear/TV + Apple + pinned CI) → **HEAD M30 closure commit (pending immediately after this file)**
- **Local-only Migrations (NOT applied to prod):**
  - `20261225050000_phase7_native_contracts.sql` (`EA209AB02654DC8E1D40E31C9BA101B9ECEEB364D9A26722B5171B22A1125594`)
  - `20261225060000_phase7_security_closure.sql` (`0E9232681E4E57301E8EB5EA1D33517F16C28E197892BA5102833427EDBE3007`)
- **Next Recommended Action (Owner / Follow-up):**
  1. Re-run PG 17.12 replay on updated `20261225060000_phase7_security_closure.sql` (`LOCALAPPDATA=C:\Users\taras\AppData\Local\Temp\starx522-51d4ba1c0e4a4bf89fd95140b6608cdb`).
  2. Close remaining minor code-review polish items (`M5` token refresh sharing in `StarXVerticalsApiClient`, `M6` durable pairing rate-limit RPC, `M9` single cancellable pairing job on Watch/TV, Android real backdrop `GraphicsLayer` capture, full PKCE loopback exchange).
  3. Run fresh `code-reviewer` + `gsd-ui-auditor` re-pass against v3 screenshots (`docs/phase-7/evidence/m26/`).
  4. When host RAM permits (`>= 4 GB` free) or physical Android/Wear/TV/Chromebook devices connect, capture live device runtime & `gfxinfo` framestats; run WSL2 `StarX-SXIE-Verify` Linux `.deb` package build.
  5. Keep Apple targets `source-ready only` until macOS/Xcode access is available.
