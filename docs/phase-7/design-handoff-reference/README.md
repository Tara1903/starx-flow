# StarX Liquid — Phase 7 design handoff

Status: creative baseline locked, native implementation not begun. Date: 2026-12-26.

1. Open `STARX_LIQUID_CONCEPT.html` locally in a modern browser. It is an original, standalone, offline UI direction prototype using synthetic data, CSS material approximations and browser interactions. Select desktop, phone, tablet/foldable, TV, or watch, and dark/light/OLED. `P` toggles the preview toolbar; Ctrl/Cmd+K opens navigation; hover at top or Alt+Shift+T reveals desktop chrome. Non-working business actions explain that they are illustrative. The HTML is **not** a native rendering engine or release runtime.
2. Read `STARX_LIQUID_DESIGN_BLUEPRINT_VNEXT.md` as the proposed source of truth for UI, responsive behavior, interactions, optical rendering, accessibility, architecture boundaries, and native acceptance. Preserve prior working business logic and checkpoint evidence. Reconcile with the existing Phase 7 docs before implementation; do not overwrite them blindly.
3. Use `STARX_LIQUID_DESIGN_TOKENS.json` as the semantic baseline, not a mandate to bypass platform accessibility settings.
4. Review `STARX_LIQUID_REFERENCE_CATALOG.md` for primary references, candidate tools/skills, their limitations, licensing and benchmark gates. Install or integrate only after checking local availability, compatibility, licenses, and owner/environment approval. No dependency was installed by this package.
5. `STARX_LIQUID_PROJECT_DESIGN_GUIDE.md` is a project-specific skill draft, to place in the local agent's supported project skill path during the approved implementation phase. It does not claim automatic installation or alter the user's global agent config.
6. `VALIDATION_REPORT.md` records the tests actually performed on these artifacts and remaining validation. The Apple targets are source-ready goals only; compile, test, signing and stores require an appropriate Apple toolchain.

No native Kotlin source, backend, production system, repository worktree, device, external account or paid service was changed. Web design parity remains a shared design language, not an expansion of the native device scope.
