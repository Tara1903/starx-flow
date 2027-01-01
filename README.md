# StarX Flow

StarX Flow is an **AI-powered Business Operating System** and **AI receptionist** for service businesses worldwide. It unifies Website Chat, verified Business Email, Meta-approved WhatsApp/Instagram/Messenger, real-time Google & Outlook Calendar sync (with PostgreSQL double-booking locks), CRM, orders, tasks, and workflow automation — plus a remote **MCP server** (`OAuth 2.1 + PKCE S256`) at `/api/mcp`.

Plans start at **$19/mo** with a **7-day free trial** and **0% booking commission**.

[Website](https://starx-flow.runs-on.dev) · [Downloads (Windows, Android, TV, Wear OS, Web)](https://starx-flow.runs-on.dev/download) · [MCP & Developer Docs](https://starx-flow.runs-on.dev/docs/connect) · [Android build guide](mobile/ANDROID_RELEASE.md) · [Release runbook](docs/development/CONSOLIDATED-RELEASE.md)

## Architecture

```mermaid
flowchart LR
  Browser[Public website and workspace console] --> Web[Next.js routes]
  Clients[Windows, Android, TV & Wear OS apps] --> Web
  Clients --> Cache[Scoped SQLDelight / Room cache and outbox]
  Web --> Auth[Supabase Auth, browser PKCE & QR pairing]
  Web --> DB[PostgreSQL and Supabase Storage]
  Web --> AI[Gemini and NVIDIA NIM adapters]
  Web --> Delivery[Authorized messaging and calendar providers]
  Web --> MCP[Remote MCP Server /api/mcp]
  Web --> Jobs[Workspace job processor]
  Jobs --> Push[Firebase Cloud Messaging & Web Push]
  Push --> Clients
  Web --> Download[Unified release catalog /download]
```

- **Web** uses Next.js, React, TypeScript, Tailwind and Motion. The public optical engine implements WebGL surfaces, layered materials and navigation refraction with reduced-motion and rendering fallbacks. The mobile showcase lives at `/app`.
- **Server** checks the authenticated user and selected workspace before protected operations. Supabase stores tenant data and job state. AI, delivery and billing providers use server-side configuration. Feature access depends on provider approval and workspace entitlements.
- **Mobile & Companion** use Kotlin Multiplatform and Compose: Android Phone/Tablet/Foldable **v1.1.1** (build 11, **Android 10.0 / API 29** minimum), Windows Desktop **v1.1.0**, Android TV **v1.1.0 Beta** (QR sign-in), and Wear OS **v1.1.0 Beta** (companion APKs hosted under tag `v1.1.2-phase8`). Includes FCM notifications, Web Push, Crashlytics, Performance, and scoped offline storage. iOS/macOS packaging requires Xcode and Apple Developer signing.

## Run locally

Install Node.js 22 and npm. Use `.env.example` with a local or isolated development project. Leave unrelated provider settings blank. Keep signing configuration and all credentials outside Git.

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`. The browser regression runner uses synthetic data and loopback services.

```bash
npm run lint
npm run test:seo
npm run test:integrity
node --import tsx tests/test-android-download.ts
npm run test:user-behavior -- mobile-launch
npm run build
```

For Android, install JDK 17 or later and Android SDK 35, then run from `mobile` on Windows:

```powershell
.\gradlew.bat :shared:testDebugUnitTest :composeApp:assembleDebug
```

Production promotion is a separate step. The manual Vercel workflow runs CI checks. See the release runbook for migration review, preview isolation, rollback identification and the APK approval gate.
