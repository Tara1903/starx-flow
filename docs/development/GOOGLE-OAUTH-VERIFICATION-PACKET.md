# Google OAuth Verification Resubmission Packet (StarX Flow)

This document aligns the StarX Flow codebase, Privacy Policy (`https://starx-flow.runs-on.dev/privacy`), Google Cloud Console configuration, test reviewer account setup, and demonstration video script with the Third-Party Data Safety Team requirements.

---

## 1. Exact Scope Alignment (Least Privilege)

StarX Flow requests only the narrowest Google OAuth scopes required for its user-facing scheduling integration:

| Scope URI | Google Calendar Endpoints Called | User-Facing Feature Demonstrated |
|---|---|---|
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | `GET /calendar/v3/users/me/calendarList` | Displays the user's connected Google Calendars in **Dashboard → Settings → External integrations & channels → Switch calendar** so the merchant can choose which Google Calendar receives bookings. |
| `https://www.googleapis.com/auth/calendar.events` | `GET`, `POST`, `PATCH`, `DELETE /calendar/v3/calendars/{calendarId}/events` | 1. Checks busy times (`events.list`) so occupied slots on the selected Google Calendar are blocked on the **Public Booking Page** (`/book/[orgId]`).<br>2. Creates events (`events.insert`) on the selected Google Calendar when appointments are booked in **Bookings & schedule** (`New Appointment`) or `/book/[orgId]`.<br>3. Cancels/deletes synced events (`events.delete`) from the user's Google Calendar when cancelled in **Bookings & schedule**. |
| `openid`, `email`, `profile` | `GET /oauth2/v3/userinfo` | Displays the connected Google account email/name badge on the Settings integration card. |

> **Critical Google Cloud Console Sync Step (Owner Action Required Before Recording / Submitting):**
> 1. In **Google Cloud Console → Google Auth Platform → Data Access → Add or remove scopes**, replace `https://www.googleapis.com/auth/calendar.readonly` with `https://www.googleapis.com/auth/calendar.calendarlist.readonly` while keeping `https://www.googleapis.com/auth/calendar.events`, `openid`, `email`, and `profile`.
> 2. Verify **Google Auth Platform → Branding → App domain → Application privacy policy link** is set to `https://starx-flow.runs-on.dev/privacy`.
> 3. **Do NOT deploy scope changes to unverified public traffic** if existing verified users rely on the current production deployment (`e235f93`), or deploy to an isolated staging URL / Vercel Preview branch with matching `GOOGLE_CALENDAR_CLIENT_ID` / test users allowed while verification is reviewed (keep Cloud Console Publishing Status = **In Production** per Google's notice).

---

## 2. Privacy Policy Disclosure Update

`src/app/privacy/PrivacyClient.tsx` (`https://starx-flow.runs-on.dev/privacy`, Section 5 `#google-user-data`) now explicitly includes:
- Exact OAuth scopes requested (`calendar.calendarlist.readonly`, `calendar.events`, `openid`, `email`, `profile`)
- **Google User Data Accessed** (account email/name, calendar list + time zones, and event time ranges/titles/statuses)
- **How StarX Flow Uses Google User Data** (target calendar selection, real-time busy-slot conflict blocking, and creating/updating/deleting booking events)
- **Data Sharing, Transfer & Prohibited Uses** (no selling/renting/advertising, no external AI model training, strict limited-use sub-processor limits)
- **Data Storage & Protection** (AES-256-GCM encrypted token storage, TLS 1.3, PostgreSQL RLS workspace isolation)
- **Data Retention & Revocation** (clicking *Disconnect* revokes the OAuth token via `https://oauth2.googleapis.com/revoke` and deletes `connected_accounts` + `external_calendars` rows immediately; `https://myaccount.google.com/permissions` + `/api/gdpr/delete`)
- Exact verbatim **Google API Services User Data Policy (Limited Use)** link & attestation.

---

## 3. Active Test Account Requirements (Zero Blockers for Reviewer)

Before replying to Google, create or reuse one dedicated workspace staff/owner test account with **all friction removed**:
1. Password sign-in enabled at `https://starx-flow.runs-on.dev/login` (no email OTP challenge, no phone SMS/2FA prompt, no credit card / billing checkout wall).
2. Pre-assigned verified workspace membership (`owner` role in an active `pro` or `growth` workspace).
3. Ensure that Google reviewer's test account (or a dedicated test Google Workspace/Gmail account provided in the email reply — never an account with 2-Step Verification blocking automated review) is permitted to test the OAuth consent screen (`Switch calendar` / `Connect Google`).

---

## 4. 90-Second Demo Video Shotlist (Satisfies Every Reviewer Criterion)

Record in **1080p** (clear URL bar visible throughout) following these exact steps:
1. **Sign In & Open Settings (`0:00–0:15`):** Navigate to `/login`, sign in with the test credentials (URL visible), open **Dashboard → Settings**, scroll to **External integrations & channels → Google Calendar**.
2. **OAuth Consent Screen (`0:15–0:35`):** Click **Connect Google**. On the Google OAuth consent screen, show the client/app name and URL bar clearly, click **"Continue"** / **"Select all"** or expand **"Show all services"** so **both** sensitive scopes (`See the list of Google calendars you're subscribed to` / `calendar.calendarlist.readonly` and `View and edit events on all your calendars` / `calendar.events`) are fully expanded and legible before granting access.
3. **Calendar List Scope (`0:35–0:45`):** After redirect back to `/dashboard?section=settings&connected=google_calendar`, show the connected Google email badge and click **Switch calendar** -> open the **Target Google Calendar** dropdown showing all calendars fetched via `calendar.calendarlist.readonly`.
4. **Read Busy Slots & Create Event (`0:45–1:15`):**
   - Switch to a second browser tab showing **Google Calendar (`calendar.google.com`)** where a busy event (e.g. `Blocked Dentist Slot` at `10:00–11:00`) already exists tomorrow.
   - Open StarX Flow's **Public Booking Page** (`/book/<orgId>`) -> pick tomorrow's date -> show `10:00` is unavailable/blocked due to the busy Google Calendar event (`events.list` under `calendar.events`).
   - Book an open slot (e.g., `14:00–15:00`) via `/book/<orgId>` or **Dashboard → Bookings & schedule → New Appointment** -> refresh the **Google Calendar** tab (`calendar.google.com`) and point to the newly created `StarX: ... Consultation` event (`events.insert`).
5. **Delete / Cancel Event & Disconnect (`1:15–1:30`):**
   - Back in **Dashboard → Bookings & schedule**, click **Cancel** on that appointment -> confirm cancellation (`events.delete`).
   - Refresh **Google Calendar** (`calendar.google.com`) and show the event is **removed** from the user's Google Calendar.
   - *(Optional closing)* Click **Disconnect** in Settings to show clean revocation.

---

## 5. Copy-Paste Reply Email Template (Third-Party Data Safety Team)

> Subject: Re: Verification Request — StarX Flow (Least-Privilege Scopes, Updated Privacy Policy, Demo Video & Test Access)
>
> Hello Third-Party Data Safety Team,
>
> Thank you for your review and feedback. We have completed all requested updates:
>
> 1. **Narrowed Scopes (Least Privilege) & Scope Matching:**
>    We replaced `https://www.googleapis.com/auth/calendar.readonly` with the strictly narrower `https://www.googleapis.com/auth/calendar.calendarlist.readonly` scope in both our application OAuth request and Google Cloud Console submission. Our application now requests only:
>    - `https://www.googleapis.com/auth/calendar.calendarlist.readonly` — used solely to list the user's Google Calendars (`calendarList.list`) so the workspace administrator can select which calendar receives bookings in **Dashboard → Settings → Switch calendar**.
>    - `https://www.googleapis.com/auth/calendar.events` — used to read busy time intervals (`events.list`) to prevent double-bookings on the booking page, create synced appointment events (`events.insert`), and delete/cancel events (`events.delete`) directly on the user's selected Google Calendar when cancelled in StarX Flow.
>    - `openid`, `email`, `profile` — used only to label the connected Google account email in Workspace Settings.
>
> 2. **Updated Privacy Policy:**
>    We updated Section 5 ("Google User Data & Google Calendar API Disclosure") at `https://starx-flow.runs-on.dev/privacy#google-user-data` to detail exactly what Google user data is accessed, how it is used, AES-256-GCM encryption & retention/revocation controls, non-sharing/non-training commitments, and adherence to the Google API Services User Data Policy (Limited Use).
>
> 3. **New Demonstration Video:**
>    [INSERT_YOUTUBE_UNLISTED_OR_DRIVE_LINK]
>    Timestamps:
>    - `0:00`: Login & Settings → Connect Google
>    - `0:15`: Expanded Google OAuth Consent Screen displaying all requested scopes
>    - `0:35`: Connected Google Calendar dropdown populated from `calendar.calendarlist.readonly`
>    - `0:45`: Existing busy Google Calendar event blocking slot on StarX Flow booking page (`calendar.events`) + new appointment creation reflected in `calendar.google.com`
>    - `1:15`: Appointment cancellation in StarX Flow deleting the event from `calendar.google.com`
>
> 4. **Test Account Credentials & Step-by-Step Navigation:**
>    - Login URL: `https://starx-flow.runs-on.dev/login`
>    - Test Email: `[TEST_REVIEWER_EMAIL]`
>    - Test Password: `[TEST_REVIEWER_PASSWORD]` (no phone/SMS verification or payment wall required)
>    - Navigation:
>      1. Sign in with the test account above.
>      2. Open **Settings** from the left sidebar (`/dashboard?section=settings`) → scroll to **External integrations & channels → Google Calendar** → click **Connect Google**.
>      3. After completing OAuth consent, click **Switch calendar** to view/select from your Google Calendars.
>      4. Open **Bookings & schedule** (or copy/open the **Public booking link**) to create an appointment and verify it appears in `calendar.google.com`, then click **Cancel** (✕) on the appointment row and verify it is removed from `calendar.google.com`.
>
> Best regards,  
> StarX Flow Team
