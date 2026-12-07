# Google OAuth Verification Resubmission Packet — Project `starx-496921` (StarX Flow)

> **Purpose:** Resolves both December 4, 2026 Google Third-Party Data Safety review findings on project `starx-496921`:
> 1. **Privacy policy requirements** (`https://starx-flow.runs-on.dev/privacy`)
> 2. **Request minimum scopes**
>
> **Important Guardrail:** Do **not** submit a new verification request until **after** the production deployment is verified **and** the manual Google Cloud Console scope updates below match the runtime OAuth request 1:1.

---

## 1. Exact Scope Mapping & Minimum OAuth Scope List

### A. Google Calendar Integration (`/api/integrations/google/oauth/authorize`)

| Scope URI | Google API Operations Used | User-Facing Feature Requiring Access | Verdict |
| :--- | :--- | :--- | :--- |
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | `GET /calendar/v3/users/me/calendarList` | Lists the merchant's Google Calendars (`id`, `summary`, `primary`, `timeZone`) during initial OAuth connection and in **Workspace Settings → External integrations & channels → Switch calendar** so the user picks which calendar syncs appointments. | **RETAIN (Sensitive)** — narrowest Calendar API scope supporting `calendarList.list`. |
| `https://www.googleapis.com/auth/calendar.events` | `GET`, `POST`, `PATCH`, `DELETE /calendar/v3/calendars/{calendarId}/events` | 1. **Read busy events (`GET`):** Blocks already-busy Google Calendar intervals on `/book/[orgId]` booking pages, workspace availability checks, and renders external events in **Bookings & schedule**.<br>2. **Create event (`POST`):** Syncs newly booked StarX Flow appointments.<br>3. **Reschedule (`PATCH`):** Updates synced event times/attendees when an appointment is rescheduled.<br>4. **Cancel/Delete (`DELETE`):** Deletes synced event when cancelled in StarX Flow. | **RETAIN (Sensitive)** — `calendar.events.readonly` breaks write/reschedule/cancel, and `calendar.events.owned` cannot read pre-existing user events for double-booking prevention. |
| `openid`, `email` | `GET /oauth2/v3/userinfo` | Retrieves only the connected Google account email address (`accountIdentifier`) to label the connected Google integration in Workspace Settings and Calendar. | **RETAIN (Non-sensitive)** |

### B. Optional Google Sign-In (`src/store/authStore.ts` → Supabase Auth `signInWithOAuth`)

- If Supabase Auth (*Continue with Google*) shares the same OAuth 2.0 Web Client under `starx-496921`, Supabase requests non-sensitive OpenID Connect scopes **`openid`**, **`email`**, and **`profile`** strictly for user authentication and initial profile setup.
- **Calendar Connect itself (`GoogleCalendarAdapter.getAuthUrl`) no longer requests `profile`**, because Workspace Settings and Calendar UI display only `email` (`accountIdentifier`) and `calendarName`.

---

## 2. Scopes to Remove in Google Cloud Console (`starx-496921`)

In **Google Cloud Console → Google Auth Platform → Data Access → Add or remove scopes**, ensure the configured scopes match **only** the minimal set:

- **REMOVE (Too Broad):**
  - `https://www.googleapis.com/auth/calendar.readonly` *(replaced cleanly by `https://www.googleapis.com/auth/calendar.calendarlist.readonly` — already removed from runtime code)*
  - `https://www.googleapis.com/auth/calendar` *(if present — never requested at runtime)*
  - `https://www.googleapis.com/auth/userinfo.profile` (`profile`) **only if** the `starx-496921` OAuth client is dedicated solely to Google Calendar Connect rather than also powering Supabase *Continue with Google* authentication. *(If Supabase Google Sign-In uses this same client, keep non-sensitive `userinfo.profile` for Sign-In only and document both flows clearly.)*
- **KEEP (Exact Sensitive Calendar Scopes):**
  - `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
  - `https://www.googleapis.com/auth/calendar.events`
  - Plus non-sensitive `openid` and `https://www.googleapis.com/auth/userinfo.email` *(and `userinfo.profile` only if shared with Supabase Google Sign-In)*.

---

## 3. Sensitive Scope Justifications (Copy-Paste for Google Cloud Console Form)

### Scope 1: `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
> StarX Flow is a multi-tenant booking and front-desk operations platform for service businesses. Users connect their Google account in Workspace Settings → External integrations & channels and use the "Switch calendar" control to choose which specific Google Calendar (e.g., primary clinic calendar vs. staff calendar) receives customer bookings and supplies busy-time availability. We call `GET /calendar/v3/users/me/calendarList` solely to populate that calendar selector and detect the calendar's timezone. We replaced the broader `calendar.readonly` scope with `calendar.calendarlist.readonly` because StarX Flow does not need to read calendar ACLs, settings, or secondary calendar details outside event synchronization.

### Scope 2: `https://www.googleapis.com/auth/calendar.events`
> When a workspace connects Google Calendar, StarX Flow must both (a) read the merchant's existing external events (`GET /calendar/v3/calendars/{calendarId}/events`) to block busy times on public booking pages (`/book/[orgId]`) and prevent double-bookings across pre-existing personal or clinic events, and (b) create (`POST`), reschedule (`PATCH`), and cancel/delete (`DELETE`) appointment events directly on the user's selected Google Calendar when appointments are booked, updated, or cancelled inside StarX Flow. Read-only scopes (`calendar.events.readonly`) would break appointment creation, rescheduling, and cancellation; `calendar.events.owned` cannot read existing events created outside StarX Flow and would allow double-bookings. No broader calendar administration scopes are requested.

---

## 4. Updated Privacy Policy Verification

- **Verified Privacy Policy URL:** `https://starx-flow.runs-on.dev/privacy` *(Google User Data section anchor: `https://starx-flow.runs-on.dev/privacy#google-user-data`)*
- **What Changed in `src/app/privacy/PrivacyClient.tsx` (Dec 7, 2026):**
  1. Segregated **Google API User Data & Limited Use Policy** (`Section 5`) cleanly from general platform data (`Section 1`), establishing affirmatively that Google user data is used **solely to provide and improve user-facing features prominent in the StarX Flow UI**, and for **no other purpose**.
  2. Listed exact minimum scopes requested for Google Calendar Connect (`calendar.calendarlist.readonly`, `calendar.events`, `openid`, `email`) and optional Google Sign-In (`openid`, `email`, `profile`).
  3. Explicitly excluded Google user data (raw, aggregated, anonymized, or derived) from advertising, retargeting, data brokerage, creditworthiness, unrelated marketing, Knowledge Base embeddings, external analytics, and **developing, improving, fine-tuning, or training any generalized, foundational, internal, or third-party AI/ML models**. Clarified that AI booking availability checks pass only anonymous open/booked slot windows—never private Google event titles, descriptions, or attendees.
  4. Documented storage encryption (**AES-256-GCM** tokens at rest, **TLS 1.3** in transit, PostgreSQL **RLS** workspace isolation, on-demand event display vs minimal ID mappings), strict transfer restrictions (naming **Supabase Inc.** & **Vercel Inc.** as bound infrastructure processors, explicitly excluding Gemini/NVIDIA/Creem/Resend/Meta, requiring prior affirmative consent for any M&A policy change), and strict human-access prohibitions.
  5. Documented immediate OAuth revocation (`https://oauth2.googleapis.com/revoke`) on **Disconnect** in Workspace Settings and automatically on account erasure via `/api/gdpr/delete`, plus `https://myaccount.google.com/permissions`.
  6. Included direct verbatim adherence attestation and links to both the Google API Services User Data Policy (Limited Use) and Google Workspace API User Data & Developer Policy.

---

## 5. Remaining Manual Google Cloud Console & Submission Actions (Owner Checklist)

1. **Sync Scopes in Google Cloud Console (`starx-496921`):**
   - Open **Google Cloud Console → Google Auth Platform → Data Access → Add or remove scopes**.
   - Remove `https://www.googleapis.com/auth/calendar.readonly` (and `calendar` if listed).
   - Confirm `https://www.googleapis.com/auth/calendar.calendarlist.readonly` and `https://www.googleapis.com/auth/calendar.events` (plus non-sensitive `openid` / `userinfo.email`, and `userinfo.profile` only if shared with Supabase Google Sign-In) are saved.
   - Verify **Branding → Application privacy policy link** points to `https://starx-flow.runs-on.dev/privacy`.
2. **Capture Updated Demonstration Video (Recommended):**
   - Since the December 4 review flagged minimum scopes, record a clean 90-second 1080p screencast (with URL bar visible) **after** updating Cloud Console scopes so the Google OAuth consent screen in the video displays **the exact updated scope list**:
     - `0:00` — Sign into `https://starx-flow.runs-on.dev/login` → open **Dashboard → Settings → External integrations & channels**.
     - `0:15` — Click **Connect Google** → expand the OAuth consent screen scopes showing `calendar.calendarlist.readonly` and `calendar.events` clearly before granting.
     - `0:35` — Click **Switch calendar** (`calendarList.list`) and select a target calendar.
     - `0:45` — Show an existing busy event in `calendar.google.com` blocking the corresponding time on `/book/<orgId>`, create a booking (`events.insert`), reschedule it (`events.patch`), and verify updates in `calendar.google.com`.
     - `1:15` — Cancel the appointment (`events.delete`) and show removal in `calendar.google.com`, then click **Disconnect** (`oauth2.googleapis.com/revoke`).
   - Upload to YouTube (Unlisted) or Google Drive and paste the URL into Section 6 below.
3. **Confirm Reviewer Test Account:**
   - Ensure a non-2FA Google test user and StarX Flow password login (`owner` role, no payment wall/OTP prompt) remain ready before submitting.
4. **Reply / Resubmit Verification Request** once steps 1–3 are complete.

---

## 6. Copy-Paste Verification Team Response

> Subject: Re: [starx-496921] OAuth Verification Remediation — Minimum Scopes & Updated Limited Use Privacy Policy
>
> Hello Google Trust & Safety / Third-Party Data Safety Team,
>
> Thank you for your December 4, 2026 review of project `starx-496921` (**StarX Flow**). We have permanently resolved both remaining items in production and synchronized our Google Cloud Console configuration:
>
> 1. **Privacy Policy (`https://starx-flow.runs-on.dev/privacy#google-user-data`):**
>    - Updated Section 1 and Section 5 (*Google API User Data & Limited Use Policy*) on December 7, 2026 to make clear that StarX Flow accesses, uses, stores, and transfers Google user data **solely to provide and improve user-facing calendar/authentication features prominent in our UI**, and for **no other purpose**.
>    - Explicitly excludes all Google user data (raw, aggregated, anonymized, or derived) from advertising, retargeting, data brokerage, unrelated marketing, external analytics, Knowledge Base embeddings, and developing, improving, or training any generalized, foundational, internal, or third-party AI/ML models (backed by code-level isolation where availability checks evaluate only anonymous open/booked slot windows).
>    - Discloses exact Google data accessed, AES-256-GCM encryption + TLS 1.3 + PostgreSQL RLS safeguards, bound infrastructure subprocessors (`Supabase Inc.`, `Vercel Inc.`), human access restrictions, retention tied strictly to active connection, and immediate revocation (`https://oauth2.googleapis.com/revoke`) via Workspace Settings **Disconnect**, `/api/gdpr/delete`, or Google Account Permissions.
>
> 2. **Minimum OAuth Scopes:**
>    - Removed `https://www.googleapis.com/auth/calendar.readonly` from both our runtime authorization request and Google Cloud Console submission, and removed the unused `profile` scope from our Google Calendar Connect OAuth flow.
>    - Our Google Calendar integration now requests strictly the minimum scopes required:
>      - `https://www.googleapis.com/auth/calendar.calendarlist.readonly` — lists subscribed calendars (`GET /calendar/v3/users/me/calendarList`) for the **Switch calendar** selector in Workspace Settings.
>      - `https://www.googleapis.com/auth/calendar.events` — reads existing busy intervals (`events.list`) to prevent double-bookings on booking pages and creates/reschedules/cancels synced appointments (`events.insert`, `events.patch`, `events.delete`).
>      - `openid`, `email` — retrieves only the connected Google email address shown in Workspace Settings.
>      *(Standard OpenID `openid`, `email`, `profile` scopes are requested only if a user chooses optional Google Sign-In authentication.)*
>
> 3. **Updated Demo Video & Test Credentials:**
>    - Demo Video Link: `[INSERT_UNLISTED_VIDEO_URL]`
>    - App Login URL: `https://starx-flow.runs-on.dev/login`
>    - Test Account Email: `[TEST_REVIEWER_EMAIL]`
>    - Test Account Password: `[TEST_REVIEWER_PASSWORD]`
>
> Please let us know if any additional clarification is required.
>
> Best regards,  
> StarX Flow Security & Engineering Team
