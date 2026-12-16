# StarX Flow — SEO, Schema & Discoverability Audit

Audit target: `src/lib/seoConfig.ts`, `src/components/seo/SchemaMarkup.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`, `public/llms.txt`, `public/llms-full.txt`, and route metadata (`page.tsx` files).

---

## Findings & Remediation Plan

1. **`src/lib/seoConfig.ts` & Route `page.tsx` Metadata:**
   - Remove `"under 5 minutes"` from `/ai-automation` metadata (`title`, `description`, OG/Twitter).
   - Remove `"under 2 seconds"` from `/whatsapp-ai-chatbot` metadata and qualify Meta WhatsApp / Instagram descriptions so search snippets do not misrepresent Meta App Review timing as already self-serve live.
   - Check `/product`, `/features`, `/how-it-works`, `/ai-agents`, `/industries`, `/integrations`, `/pricing`, `/demo`, `/contact`, `/about`, `/app`, `/resources` titles and descriptions for consistent `"StarX Flow — AI Business Operating System"` positioning, `7-day free trial`, and `19 categories / 153 business types`.
2. **`src/components/seo/SchemaMarkup.tsx`:**
   - Verify `SoftwareApplication`, `Organization`, `OfferCatalog` / `AggregateOffer`, and `FAQPage` structured data match actual `CANONICAL_PLANS` USD prices (`$0` 7-day trial, `$19` Single Platform, `$29` Starter, `$59` Growth, `$99` Pro; zero booking commissions) and accurate platform feature lists.
3. **`public/llms.txt` & `public/llms-full.txt`:**
   - Bring AI crawler reference files into 100% alignment with `PRODUCT_TRUTH_MATRIX.md`:
     - Cite `19 industry categories and 153 business types` (plus `13` curated public `/industries/[id]` playbooks).
     - Document all 15 AI/workspace intelligence upgrades honestly.
     - Clearly state channel readiness (`Web Chat` + `Verified Email` live; `WhatsApp/Instagram/Messenger` awaiting Meta App Review; `Google Calendar` OAuth approved; `Outlook` configurable; `Android APK` at `/app`, Play/App Store coming soon; `SMS/POS/Voice/iOS` deferred; `Baileys` removed).
     - Match `/demo` (`demo_requests` + CRM + Resend follow-up) and `/contact` (`mailto:` draft) behavior truthfully.
4. **Heading Hierarchy, Alt Text & Reduced-Motion Parity:**
   - Enforce single `<h1>` per public route (`HomeBlueprint` renders Hero `<h1>`, subsequent sections use `<h2>`/`<h3>`).
   - Update `<img alt="...">` attributes on updated/repaired screenshots so they accurately describe synthetic demonstrations without referencing deferred features.
   - Confirm `prefers-reduced-motion` and no-WebGL fallbacks display complete, high-contrast commercial copy and interactive controls.
