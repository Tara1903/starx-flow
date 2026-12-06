# StarX Flow

StarX Flow brings customer conversations, bookings, CRM, orders, tasks and AI-assisted work into one workspace for service businesses. Staff can take over conversations and see the work that follows from them. The Android companion shares the same workspace and API contracts as the web console.

[Product website](https://starx-flow.runs-on.dev) · [Android build guide](mobile/ANDROID_RELEASE.md) · [Release runbook](docs/development/CONSOLIDATED-RELEASE.md) · [Codex evidence](docs/codex-evidence/README.md)

## Architecture

```mermaid
flowchart LR
  Browser[Public website and workspace console] --> Web[Next.js routes]
  Android[Compose Multiplatform app] --> Web
  Android --> Cache[Scoped SQLDelight cache and outbox]
  Web --> Auth[Supabase Auth and workspace roles]
  Web --> DB[PostgreSQL and Supabase Storage]
  Web --> AI[Gemini and NVIDIA adapters]
  Web --> Delivery[Authorized messaging and calendar providers]
  Web --> Jobs[Workspace job processor]
  Jobs --> Push[Firebase Cloud Messaging]
  Push --> Android
  Web --> Download[Approved APK release route]
  Download --> DB
```

- **Web** uses Next.js, React, TypeScript, Tailwind and Motion. The public optical engine implements WebGL surfaces, layered materials and navigation refraction with reduced-motion and rendering fallbacks. The mobile showcase lives at `/app`.
- **Server** checks the authenticated user and selected workspace before protected operations. Supabase stores tenant data and job state. AI, delivery and billing providers use server-side configuration. Feature access depends on provider approval and workspace entitlements.
- **Mobile** uses Kotlin Multiplatform and Compose, with Android 8.0 as the minimum. Android uses the shared API client, scoped offline storage and Firebase for notifications. iOS packaging needs Xcode and device verification.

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
