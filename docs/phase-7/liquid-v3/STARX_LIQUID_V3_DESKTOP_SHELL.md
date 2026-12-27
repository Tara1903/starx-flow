# StarX Liquid V3 — Immersive Desktop Shell

**Primary Render:** `renders/a-shell-immersive-{dark,light}.png`

## 1. Zero Classic Title Bar Philosophy
StarX Flow treats desktop screens as a calm operating canvas rather than a document browser wrapped in heavy chrome. The top edge remains clean at rest; moving the pointer to the top edge or pressing **`Alt+Shift+T`** smoothly reveals the floating **Window Controls Capsule** (`Apex Dental Studio · Alt+Shift+T · — □ ×`) with zero layout reflow.

## 2. Multi-Window, Snap & Fullscreen Safety
- **Windows 11 Snap Zones:** Borderless frame preserves OS snap layouts (`½`, `⅓`, `¼` splits) via native Win32 DWM / `WM_NCHITTEST` (implemented post-approval).
- **Multi-Monitor Persistence:** Primary monitor (`2560×1440` borderless max) hosts split Inbox/CRM panes + floating **PiP Companion**; Monitor 2 hosts a **Detached Inspector** (`AI Workforce Inspector`) that remembers its exact monitor coordinates, size, and attachment state.
- **Zero Fullscreen Trap:** `Esc` exits fullscreen and restores revealed chrome immediately on every OS.
- **Configurable Dock Positions:** Users can anchor the Split Crystal Dock to **`Bottom` (default)**, **`Left Rail`**, or **`Right Rail`** — saved independently per monitor/workspace preset.

## 3. Platform-Native Window Chrome Parity
| OS | Native Chrome Treatment | Validation Status |
|---|---|---|
| **Windows 11** | DWM borderless frame + Snap Layouts + floating reveal pill | Prototype ready; native JNA `WM_NCHITTEST` post-approval |
| **macOS** | Traffic lights (`● ● ●`) + Tahoe glass vibrancy + `Cmd+K` global menu | **`Source-ready only` — no macOS host** |
| **Linux (Wayland / X11)** | CSD safe solid shadow border when compositor omits blur | Prototype ready; compositor fallback required |
| **Chromebook (1366×768)** | Compact hybrid keyboard + `48dp` touch button sizing | Prototype ready |

## 4. Responsive Clearance Rule
Below `1260px` viewport width, `.win-reveal` shifts vertically to `top: 52px` so it never collides with the topbar `sync-chip` or `search-pill` (`renders/a1-spatial-bento-1280x720.png`).
