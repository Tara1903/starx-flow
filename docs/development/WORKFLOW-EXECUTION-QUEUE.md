# Approved product-outcome execution queue

The final owner-approved direction is in [APPROVED-1.0-SCOPE](APPROVED-1.0-SCOPE.md). This queue reflects all retained 1.0 capabilities (including Autonomous AI Agent Fleet, Automated Lead Finder, WhatsApp Voice-Note Transcription, AI Playground, Digital Waivers & Health Intake, GDPR Export/Erasure, Mobile Offline Sync, and Mobile Push Notifications) while preserving all 60 original workflow IDs and their unchanged acceptance criteria.

| Order | User-visible outcome | Original workflow IDs | Closure dependency |
|---|---|---|---|
| P1 | Scope synchronization, remove Baileys & direct WhatsApp calling, restrict deferred SMS/Twilio, Voice AI, Square/Clover POS & deposits | baileys (Removed), whatsapp-voice (calling Removed), sms-voice (Deferred), pos (Deferred), booking-payments (Conditional) | Local implementation & verification |
| P2-A1 | Owner signs in, configures workspace/services, resets password, invites staff; staff selects verified workspace | staff-auth, otp, recovery-auth, workspace-setup, team-invites, tenant-rbac, profile, admin, admin-audit | Isolated Auth/invite host for hosted closure |
| P2-A2 | Staff works workspace-owned customers, deals, tasks and orders through durable readback | crm-leads, crm-deals, tasks, orders, dashboard-home | Workspace role and tenant-safe database writes |
| P2-A3 | Customer books a service that staff sees, cancels, and recovers via reminders/post-visit | calendar, public-booking, post-visit | Service/hours, conflict-safe reservation, confirmation channel |
| P2-A4 | Web/email/Meta inquiries reach unified inbox; AI or staff hands off and replies | widget, email-channel, inbox, inbox-ai, receptionist, whatsapp, instagram, messenger | Approved live channel; bounded AI provider |
| P3-AI | Autonomous AI agent fleet, Lead Finder, KB/RAG, validated actions, Playground & voice-note transcription work end to end | ai-fleet, lead-finder, rag, ai-actions, ai-playground, provider-inference, whatsapp-voice (transcription) | Bounded orchestration, media validation, authorized search/AI providers |
| P3-OPS | CRM sequences, segmentation, automation workflows, Business OS overview & analytics match persisted state | sequences, workflows, scheduler, analytics, business-os | Consent checks, lease safety, real data readback |
| P3-COM | Owner sees Polar plan, trial, quotas and invoices matching durable events | subscriptions, usage-quotas, trial | Polar sandbox; all-producer quota enforcement |
| P4-PRIV | Digital waivers & health intake (synthetic data, strict health isolation) and GDPR export/erasure complete end to end | public-intake, gdpr | Special-category health isolation; consistent storage/DB cleanup |
| P5-MOB | Android staff manages inbox, CRM, calendar, offline mutation queue & push notifications; iOS KMP stays buildable | mobile-session, mobile-offline, notifications, android-release, ios-release (Deferred) | Device, release keystore, macOS/Xcode for iOS |
| P6-REL | Remaining Microsoft calendar reconciliation, performance/a11y/security checks & release regression pass | calendar-microsoft, public-site, search-metadata, public-availability, guest-gates, demo-form, landing-contact, onboarding-test | Remaining targeted hosted checks and applicable release authorization; Google Calendar is owner-verified complete and removed from this queue |

Permanently removed: `baileys` (WhatsApp Web linked-device/QR pairing) and direct WhatsApp calling. Deferred: `sms-voice`, `pos`, `ios-release`, advanced real-time voice AI, advanced inventory, general ERP, and unverified deposit settlement. External blockers go to [OWNER-ACTION-REQUIRED](OWNER-ACTION-REQUIRED.md) while independent local work continues.
