# StarX Liquid — Research & Resource Catalog

**Research date:** 26 December 2026. Public documentation/repositories reviewed. Rank denotes relevance to this project, not popularity. No tools or packages have been installed on the owner's Windows machine. No paid plan is required by this research. Pin exact commit/release and inspect dependencies/licenses before adoption. Do not execute remote install scripts blindly. Use legally reusable code only with notices, and references as principles, not proprietary interface asset copies.

## Priority resources

| Rank | Resource | Use | Cost/licensing and decision |
|---:|---|---|---|
| 1 | [Android Graphics Shading Language](https://developer.android.com/develop/ui/views/graphics/agsl) and [Compose graphics modifiers](https://developer.android.com/develop/ui/compose/graphics/draw/modifiers) | Existing GPU Android backdrop capture, RuntimeShader, layer reuse | Official documentation; API 33+ AGSL; no added library required. Keep existing Android renderer. |
| 2 | [SkSL Runtime Effects](https://skia.org/docs/user/sksl/) | Desktop shader math, child shader source sampling and GPU pipeline | Official documentation, no new stack. Keep current proven Direct3D engine and profile. |
| 3 | [Haze](https://github.com/chrisbanes/haze), [docs](https://github.com/chrisbanes/haze/blob/main/docs/index.md) | Source-backed effects, capture/reuse ideas, refraction-driven glass and modular effect API | Apache 2.0 per upstream docs. Upstream advertises Android, desktop, Apple targets; compare isolated benchmark, do not blindly replace existing engine or import web modules. Verify exact compatibility. |
| 4 | [Kyant0 AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass), [KMP README](https://github.com/Kyant0/AndroidLiquidGlass/blob/kmp/README.md), [KMP source build file](https://github.com/Kyant0/AndroidLiquidGlass/blob/kmp/backdrop/build.gradle.kts) | SDF/refraction, optical controls, reusable composable samples; custom high-level components remain needed | Apache 2.0. KMP branch includes multiple target definitions but uses newer build tooling; inspect pinned version, do not upgrade whole project for a sample. Reference first, adopt only if benchmark wins. |
| 5 | [Apple Liquid Glass overview](https://developer.apple.com/documentation/TechnologyOverviews/liquid-glass), [HIG design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles), [materials](https://developer.apple.com/design/human-interface-guidelines/materials) | Material separation, focus, hierarchy, motion and native conventions | Free read-only reference; not license to duplicate Apple designs or assets. Native Apple APIs need future target SDK/runtime test. |
| 6 | [Compose Desktop top-level Windows management](https://kotlinlang.org/docs/multiplatform/compose-desktop-top-level-windows-management.html), [Microsoft title-bar guidance](https://learn.microsoft.com/en-us/windows/apps/design/controls/title-bar) | Undecorated Window, draggable area, custom caption/reveal, native platform rules | Official docs. WinUI documentation is design reference, not automatically supported by Compose JVM. Real Windows snap/caption/DPI verification required. |
| 7 | [Android adaptive canonical layouts](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts), [Compose focus](https://developer.android.com/develop/ui/compose/touch-input/focus) | Adaptive panes and focus navigation on devices | Official documentation. Adapt principles to actual Compose Multiplatform dependency; compact list/detail, expanded panes, D-pad/keyboard. |
| 8 | [Vico](https://github.com/patrykandpatrick/vico) | Native Compose Multiplatform accessible chart candidate | Apache 2.0. Prefer existing chart implementation if adequate; compare Vico API/platform coverage in current pinned version and avoid unnecessary full dependency on watches. |
| 9 | [Geist](https://github.com/vercel/geist-font), [license](https://github.com/vercel/geist-font/blob/main/LICENSE.txt); [Space Grotesk](https://github.com/floriankarsten/space-grotesk) | Typography | SIL OFL 1.1. Bundle trusted font files + license, test glyphs and variable font support in native renderer. Geist Sans body/numbers, Space Grotesk display, Geist Mono logs. |
| 10 | [Lucide license](https://github.com/lucide-icons/lucide/blob/main/LICENSE) | Consistent utility vector icons | ISC plus relevant Feather-derived attribution as upstream license states; keep notices. Original layered module icons, not stock Apple app icons. |

Haze and Kyant are alternatives/reference sources, not mandatory dependencies. Their latest repository branches are not proof of compatibility with the project's live pinned version or of GPU performance on the owner's hardware. Avoid mixing three renderer stacks; adopt only a narrow verified improvement. In particular, a library graphics target declaration is not an actual Apple runtime result.

## Agent skills policy and toolkit

Antigravity's [official skill docs](https://antigravity.google/docs/skills/) describe project-scoped skills under `<workspace-root>/.agents/skills/<skill-folder>/SKILL.md` and global locations. Verify the actual app/IDE context and precedence locally. Existing installed skills were *reported* during M00, not inspected here. Will not install redundant skills or execute unnecessary hooks.

| Priority | Skill / capability | Decision / practical use |
|---|---|---|
| P0 | `frontend-design` ([Anthropic upstream](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)) | Already reported present; use for strong deliberate visual hierarchy and original art direction. Upstream says complete terms in LICENSE.txt; inspect before redistribution. Don't port web code. |
| P0 | `design-taste-frontend` ([upstream](https://github.com/Leonxlnx/taste-skill), [license](https://github.com/Leonxlnx/taste-skill/blob/main/LICENSE)) | Already reported present; use anti-generic visual critique. MIT source, but inspect current skill hooks/scripts before opting in; web-specific examples not native implementation. |
| P0 | `design-system-starter`, `apple-design`, `accessibility` | Already reported present; use component/token audit, principles, native interaction and accessible controls. Source/license unknown until local inspection; no invented installation claims. |
| P0 | `gsd-ui-phase`,`gsd-ui-review` | Already reported present; independent actual screenshot and interaction reviews; add aesthetic judgment and native responsive/contrast gates, not a score-only process. |
| P0 | Project-specific StarX Liquid vNext guide | Pack contains `STARX_LIQUID_PROJECT_DESIGN_GUIDE.md`, a short project rule/skill-content draft with companion references. Integrate as a project-only guide rather than a global skill; not installed here. This is more valuable than loading many redundant generic skills. |
| P1 | [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), [Antigravity template](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/src/ui-ux-pro-max/templates/platforms/agent.json), [root license](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/LICENSE) | Useful design taxonomy, accessibility, typography and chart recommendations. Upstream explicitly supports Antigravity; root skill license MIT. Verify exact pinned subcomponent/CLI terms (an upstream license inconsistency issue was reported); prefer inspecting/manual copying only core reviewed skill, no unnecessary CLI install. Requires Python if search script used. It is not a comprehensive KMP renderer skill. |
| P1 | `android-cicd`, `worktree-guide` | Reported present, retain for resource-aware verification and isolated worktree safety. |
| P1 | Native rendering/motion/accessibility expertise | Use this blueprint plus official docs and actual code; don't invent named installed skills. |

**Activation workflow (local agent):** inventory existing project/global skills; read exact instructions and licenses, compare duplicate names and scope. Use already-installed skills first. If missing UI/UX Pro Max, obtain it from the exact official repo only after reviewing a pinned commit, verify its frontmatter, scripts and compatibility, use project-scope installation if owner permits. Do not install paid tools, unreviewed plugins, browser hooks, global software or update environments automatically. Record exact source/sha/version/license and effect on local workflow. If a skill's web-only tech conflicts with Kotlin native, project blueprint takes priority; translate principles, do not add React/CSS/WebViews. Local project guide can be placed at `.agents/skills/starx-liquid-design/SKILL.md` with companion reference files in same folder; the pack's guide is prepared for that purpose, but actual install is a local owner-controlled action.

## MCP and design-tool strategy (zero-cost first)

- Primary: this design blueprint, token JSON, offline interactive concept and native Design Lab, screenshots and independent native review. No Figma/MCP dependency is required.
- Figma MCP is optional if the owner already has approved access and a Figma file. [Official Figma MCP FAQ](https://help.figma.com/hc/en-us/articles/39252411778583-Figma-MCP-server-FAQs) documents seat/plan-dependent limits. Do not assume unlimited free MCP reads or paid AI credits; no paid requirement, no private business data upload.
- 21st.dev and previous UI Discovery references may serve as visual inspiration if the user's existing access is available. Do not install a React component from these into KMP or pay for anything; current integration/plan not verified in this session.
- Official Android/Compose, Apple HIG and Microsoft windows documentation supplies native guidelines; desktop/browser screenshot tooling may support concept review but cannot certify native performance.
- No third-party runtime dependency solely to show a fashionable UI. Native GPU/Compose implementation remains the verified requirement.

## Visual reference mapping by module (observe principles, do not copy)

| Interface | Reference target | What to study / transfer |
|---|---|---|
| Operating shell | Apple HIG, Compose Window docs, Microsoft title-bar guidance | material vs content separation, revealed custom chrome, native drag/resize, safe control zones |
| Launcher/dock | OS app-launcher concepts, Raycast command launcher (product inspiration) | legible original icons, pinned modules, compact search, keyboard focus and disclosure |
| Dashboard | Mercury/Ramp financial product references, editorial bento | prominent numbers, asymmetric content, precise data display, generous alignment |
| Inbox | Linear/Intercom productivity principles | compact list/detail, focused message content, inspector and sticky composer |
| CRM | Attio relationship data patterns | clean dense list, customer context, timeline, meaningful pipeline states |
| Workforce | original StarX hybrid intelligence | team + network + execution timeline with actual relationship data; no decorative fake nodes |
| Calendar | native calendar and Fantastical-style workflow references | accessible day/week/month/agenda, time and status clarity |
| AI command | Raycast-like discovery principles, original StarX assistant | fast command discovery, result/action distinction, current scope, secure approvals |
| Workflow | native visual automation and existing StarX backend | typed node editor, validation, correct execution status and accessible list fallback |
| TV/watch | official Android focus/Compose and Apple platform guideline principles | 10-foot focus, glanceability, privacy, tiny surfaces and explicit handoff |

Commercial product names are design references, not verified reusable designs or a license to duplicate them. I did not inspect their current private/protected app screens; use these principles and the original concept rather than cloning proprietary screens. Public-source research above supports toolkit compatibility and licenses at the source level; exact dependency versions, actual environment, app assets, optional MCP access and branch state remain local verification tasks.
