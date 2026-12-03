# Meta `catalog_management` App Review Justification & Reviewer Walkthrough

## 1. Permission Purpose (`catalog_management` + `business_management`)

StarX Flow uses **`catalog_management`** strictly in **read-only** mode so businesses can connect their authorized Meta Commerce Product Catalogs as a verified knowledge source for their AI customer-service workforce (WhatsApp, Instagram DM, Facebook Messenger, Email, and Web Chat).

- **No Merchant Mutation:** StarX Flow never creates, updates, deletes, or adjusts prices, inventory levels, or product sets in a merchant's Meta catalog.
- **Endpoints Called (Read-Only HTTP GET only):**
  - `GET /v25.0/me/businesses?fields=id,name,owned_product_catalogs{id,name,vertical,product_count},client_product_catalogs{id,name,vertical,product_count}` — lets an authenticated workspace administrator discover and select which authorized catalog(s) to sync.
  - `GET /v25.0/{catalog_id}/products?fields=id,retailer_id,item_group_id,name,description,brand,category,product_type,availability,condition,price,sale_price,currency,url,image_url,color,size,material,pattern` — imports product names, descriptions, prices, currencies, images, availability, variants, and product URLs into workspace-isolated PostgreSQL storage (`meta_catalog_products`).
- **Real-Time Webhook & Scheduled Sync:**
  - Webhook callback URL: `https://starx-flow.runs-on.dev/api/integrations/catalog/webhook` (`items_batch`, `product_feed`) verified via `x-hub-signature-256` HMAC-SHA256 (`META_APP_SECRET`) and `META_VERIFY_TOKEN`.
  - Scheduled sync refreshes selected catalogs periodically via `/api/cron/process-jobs`.

## 2. Screencast Demonstration Instructions for Meta Reviewer

1. **Workspace Authentication & Authorization Initiation:**
   - Sign into `https://starx-flow.runs-on.dev/dashboard` as a workspace administrator (`owner` or `admin`).
   - Open **Settings -> Channels & Integrations -> Meta Product Catalog -> Connect Catalog**.
   - Click **Authorize via Meta OAuth (`catalog_management`)** (`/api/meta/auth?channel=catalog`).
2. **Meta OAuth Consent & Discovery:**
   - Approve `catalog_management` (and `business_management` if prompted for Business Portfolio catalog listing) in Meta's Facebook Login dialog.
   - Show the redirect back to StarX Flow `/dashboard?connected=catalog`.
3. **Catalog Selection & Initial Synchronization:**
   - Re-open **Manage Catalogs** in Settings to display the discovered Meta Commerce catalogs (`name`, `externalCatalogId`, `businessName`, `syncStatus`).
   - Click **Select & Sync** on the test catalog; wait for the `Synced · N products` status and preview cards (showing real price, currency, availability, and product titles).
4. **AI Workforce Customer-Facing Usage (Read-Only Grounding):**
   - Open **AI Playground** or send a message over connected **WhatsApp / Instagram / Messenger / Web Chat** asking:
     - `"What is the current price and availability of <product name>?"`
     - `"Compare <product A> and <product B> and share the link."`
     - `"Do you carry <nonexistent product>?"` (shows honest escalation to human rather than fabricating price or stock).
5. **Revocation / Disconnection:**
   - Return to **Settings -> Meta Product Catalog -> Manage Catalogs -> Disconnect**, showing encrypted credentials cleared and sync disabled cleanly.
