# StarX Command 2.0 — Division 04: Website & Content Architecture

**Status:** `REVISED_PHASE_0_PLANNING_ONLY`  
**Division:** `DIVISION 04 — WEBSITE & CONTENT` (`/command/website`)  
**Protection Rule:** Never overwrite or destabilize the existing flagship 3D WebGL external website, Particle Brain / Neural Explorer, Energy Fibres, or separate redesign branch (`feat/external-site-redesign`).

---

## 1. Current Public Website Reality (Verified Phase 0)
- **Zero CMS tables exist today.** All **56 URLs** listed in [src/app/sitemap.ts](file:///c:/Web%20Apps/starx-flow/src/app/sitemap.ts) (`8` base, `6` trust, `6` pillar, `2` legal, `13` industry, `13` comparison, `2` scenario/use-case, `6` resource articles) are static Next.js TSX routes.
- **SEO / AI Discovery:** [src/lib/seoConfig.ts](file:///c:/Web%20Apps/starx-flow/src/lib/seoConfig.ts) (`PAGE_META`), [src/app/robots.ts](file:///c:/Web%20Apps/starx-flow/src/app/robots.ts) (permits `OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `ChatGPT-User`, `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`; blocks `Bytespider`, `CCBot`), `public/llms.txt`, `public/llms-full.txt`, [SchemaMarkup.tsx](file:///c:/Web%20Apps/starx-flow/src/components/seo/SchemaMarkup.tsx).
- **Static Media (`public/`):** Brand SVGs, OG image, Android screenshots (`.webp`), PDFs/PPTXs. No DB media registry exists yet (`mobile-releases` is the only Storage bucket confirmed in repo code).
- **Verification Gate:** `npm run test:seo:build` (`tests/test-seo-governance.ts` + `tests/test-brand-separation-and-seo-output.ts --require-build`) runs on every CI build.

---

## 2. Hybrid Governed Content Architecture (Zero Fragile Page Builder!)

Rather than replacing Next.js TSX/WebGL scenes with arbitrary WYSIWYG HTML, StarX Command 2.0 implements a **typed, schema-validated overlay CMS** with safe compile-time fallback:

1. **Authoritative Fallback:** Existing TSX routes, `seoConfig.ts`, and `plans.ts` remain valid compile-time defaults — if DB content is unavailable, the site renders cleanly with zero outage!
2. **Typed Editable Slots:** Each public page registers allowed editable keys (e.g., `hero.eyebrow`, `hero.headline`, `hero.subheadline`, `hero.primaryCta`, `faq.items[]`, `announcement.banner`, `pricing.notes`, `changelog.entries[]`, `legal.effectiveDate`, `seo.*`). **Complex WebGL shaders, 3D geometries, scroll choreography, and layouts are NOT editable via CMS.**
3. **Zero Unsafe HTML/JS:** Rich text uses constrained Markdown/structured JSON tokens rendered via safe React components (no `dangerouslySetInnerHTML`, no `<script>` tags, no arbitrary external JS/CSS URLs; links validated to `https://` or relative `/`).
4. **Pricing Sync Guard:** Public pricing blocks read live numbers from the authoritative active `catalog_price_versions` / `plans.ts` (`$19/$190` Single Platform, `$29/$290` Starter, `$59/$590` Growth, `$99/$990` Pro, 7-day trial) — CMS editors **cannot** hardcode conflicting `$99` vs `$19` prices inside freeform marketing copy without triggering an automated accuracy validator warning!

---

## 3. Database Tables (Minimal, Category A)

1. **`public.website_content_entries`**
   - `id UUID PK`, `page_key TEXT NOT NULL` (e.g. `'/'`, `'/pricing'`, `'/about'`, `'global.announcements'`, `'global.changelog'`), `entry_type TEXT NOT NULL CHECK (entry_type IN ('page_content','seo_meta','announcement','changelog','faq','llms_fragment','reusable_block'))`, `schema_key TEXT NOT NULL`, `locale TEXT NOT NULL DEFAULT 'en'`, `published_version_id UUID`, `draft_version_id UUID`, `status TEXT NOT NULL CHECK (status IN ('draft','published','archived'))`, `is_visible BOOLEAN NOT NULL DEFAULT true`, `sort_order INTEGER NOT NULL DEFAULT 0`, `updated_at TIMESTAMPTZ`.
   - Unique `(page_key, schema_key, locale)`.
2. **`public.website_content_versions`**
   - Immutable snapshot table: `id UUID PK`, `entry_id REFERENCES website_content_entries`, `version_number INTEGER NOT NULL`, `payload JSONB NOT NULL`, `seo_meta JSONB`, `validation_report JSONB`, `change_summary TEXT`, `created_by UUID`, `approved_by UUID`, `published_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.
3. **`public.website_media_assets`**
   - `id UUID PK`, `storage_bucket TEXT NOT NULL`, `storage_path TEXT UNIQUE NOT NULL`, `public_url TEXT NOT NULL`, `mime_type TEXT NOT NULL`, `size_bytes BIGINT NOT NULL` (capped via validation), `alt_text TEXT NOT NULL`, `width INT`, `height INT`, `referenced_by_entry_ids UUID[] NOT NULL DEFAULT '{}'`, `uploaded_by UUID`, `created_at TIMESTAMPTZ`.
   - **Safe Deletion Check:** Deleting an asset referenced by any **published** `website_content_versions` row returns `409 ASSET_IN_USE`.

---

## 4. SEO, AEO, GEO & LLMO Management Center

- **Manageable Fields (per `sitemap.ts` route):** `title`, `description`, `canonicalUrl`, `ogTitle`, `ogDescription`, `ogImage`, `twitterCard`, `noindex`, `schemaJsonLd` (typed templates only: `Organization`, `SoftwareApplication`, `Product`, `FAQPage`, `Article` — no arbitrary JSON injection!), `faqItems[]`.
- **Dynamic AI Discovery Resources:** `/llms.txt` and `/llms-full.txt` generated/validated from approved DB fragments + authoritative `plans.ts` / `industries` registry (fallback to static `public/llms*.txt` until published).
- **Truthfulness Guardrails:** Automated publication check flags banned unverified claims (e.g., `"HIPAA certified"`, `"SOC 2 Type II"`, `"#1"`, fake customer reviews, `"WhatsApp live for all customers"` while Meta App Review is pending, `"14-day trial"`, `"10 workspaces"` on Pro).
- **Configured vs External Visibility:** UI labels distinguish clearly between **Configured in StarX Flow** (meta tags, sitemap, robots, `llms.txt`) and **External Search Visibility** (Search Console / external traffic = `Unavailable` until authorized read-only API exists — zero fabricated rankings or traffic charts!).

---

## 5. Ten-Step Publication & Rollback Workflow
1. Create `draft` version (`website.update`).
2. Run schema + XSS + link + pricing/claim truthfulness validator.
3. Render **authenticated preview** (signed short-lived preview token; `noindex` header enforced!).
4. Check broken links & metadata completeness.
5. Commercial/product accuracy review checklist.
6. Authorize publication (`website.publish` + Step-Up for legal/pricing/homepage/robots/llms).
7. Atomic pointer swap (`published_version_id = draft_version_id`), immutable audit row (`website.version.published`).
8. Invalidate Next.js cache via `revalidatePath(page_key)` + `revalidateTag('website-content')` (incl. `/sitemap.xml`, `/robots.txt`, `/llms.txt` when affected).
9. Server self-checks rendered public route (`HTTP 200`, expected `<title>`/`canonical`).
10. One-click **Restore Previous Version** swaps back to any historical `website_content_versions` row as a new audited publication event.

---

## 6. Website Monitoring Panel
- Real availability probes (canonical `/` + key routes from `/command/website/monitoring`), broken internal link scan, metadata error count (missing title/desc/canonical/alt), last publication result, Vercel Speed Insights / Core Web Vitals **marked `Unavailable` unless Vercel API export exists** (zero fake Lighthouse scores!).
