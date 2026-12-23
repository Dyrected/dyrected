# Dyrected Paystack Plugin Spec (`@dyrected/plugin-paystack`)

**Status:** Proposed / Future Architecture  
**Package:** `@dyrected/plugin-paystack`  
**Contract:** `pluginApi: 1` (Cloud-compatible)  
**Primary Audience:** **The everyday admin** — store owners, agency managers, event organizers, editors, and support staff.

---

## 1. Purpose: Built for the Everyday Admin

**This plugin is built for the everyday admin, not as a thin Paystack SDK wrapper for developers.**

A developer can call `POST /transaction/initialize` and verify a Paystack webhook in roughly 40 lines of code. If `@dyrected/plugin-paystack` only wrapped those two HTTP calls, it would not justify its own existence.

Its real job is to give non-technical admins a complete, trustworthy **payments workspace inside Dyrected Admin** so they can collect money, verify payments, issue refunds, manage payment links, and handle customer questions without touching code or constantly switching between dashboards.

For developers, the value is not having to rebuild that operations UI, idempotency, reconciliation, and auditability on every project — and being able to drop payments straight into Dyrected templates and sibling plugins (`@dyrected/plugin-form-builder`, `@dyrected/plugin-notifications`).

### Everyday-Admin Jobs This Plugin Solves

| What happens in real life | Without this plugin | With `@dyrected/plugin-paystack` |
| --- | --- | --- |
| "The customer says they were debited, why is the order still pending?" | Admin messages a developer or digs through two dashboards by reference. | Admin opens the order (or Payments page) and clicks **Verify with Paystack**. Status, channel, and timestamp update immediately. |
| "A client needs to pay an invoice right now." | Developer generates a payment link or builds a checkout route. | Admin clicks **Create Payment Link** on the invoice or in Payment Links, copies the URL, and sends it over WhatsApp or email. |
| "A ticket buyer cancelled and needs a refund." | Admin refunds in Paystack and forgets to update the CMS record. | Admin clicks **Issue Refund** (full or partial) inside Dyrected with a reason. The refund hits Paystack and updates the record automatically. |
| "We need a paid RSVP form or a simple 'Pay Now' button on a landing page." | Developer wires up custom checkout logic and webhook handlers. | Editor drops a **Pay Button** block onto the page or enables payment on a Form Builder form. |
| "Did we accidentally leave test mode on? Are webhooks still working?" | Nobody notices until a customer complains they never got a receipt. | A clear **Test Mode / Live Mode** banner sits at the top of the Payments workspace, alongside webhook health and recent delivery errors. |
| "Who paid this month, and which payments failed?" | Export CSVs and reconcile manually in a spreadsheet. | A live **Payments** dashboard shows revenue by currency, failed/stale pending payments needing attention, and searchable payment history. |

---

## 2. Design Principles & Non-Goals

### Principles
1. **Admin-first UX.** Every action uses plain business language ("Paid", "Waiting for payment", "Verify with Paystack", "Issue Refund"), formatted currencies (`₦25,000.00`, not `2500000`), and clear confirmation steps for money-moving actions.
2. **Zero PCI scope.** Card, bank transfer, USSD, and Apple Pay inputs stay on Paystack Checkout. Dyrected never stores card numbers or CVVs.
3. **Idempotent by default.** Duplicate webhooks, double-clicks, or retried reconciliation runs never double-mark a record paid or issue duplicate refunds.
4. **Minor-unit integrity.** All monetary amounts are stored as integer minor units (e.g. kobo for NGN, cents for USD, pesewas for GHS) alongside an explicit ISO currency code. Never use floating-point math for stored amounts.
5. **Cloud isolate safe.** Uses Web `fetch`, Dyrected's built-in HMAC-SHA512 endpoint verifier, and `ctx.resolveSecret`. Zero Node built-in dependencies (`fs`, `crypto`, `path`, etc.).
6. **Least-privilege secrets & access.** Live and test secret keys are never returned to the browser. Sensitive actions (refunds, mode/key changes) respect role permissions.

### Non-Goals
- **Not a replacement for Paystack's merchant portal.** Settlements, bank payout accounts, KYC/compliance, disputes/chargeback evidence uploads, and transfer approvals stay in Paystack.
- **Not a lowest-common-denominator payment abstraction.** The UI and schemas embrace Paystack's real concepts (references, channels, plans, subscriptions, authorization codes, kobo/minor units) rather than hiding them behind a generic interface.

---

## 3. The Everyday-Admin Experience (Admin UI)

When installed, the plugin adds a **Payments** section to the Dyrected Admin sidebar with the following views and in-context panels.

### 3.1 Mode & Safety Banner (Shown Across Payments Views)
- Derived automatically from the configured secret key prefix (`sk_test_` vs `sk_live_`) — never a separate flag that can drift out of sync.
- **Test Mode**: amber banner clearly stating *"Test Mode — no real money is being charged."*
- **Live Mode**: subtle green status chip (`Live`).
- If the configured `publicKey` prefix (`pk_test_` / `pk_live_`) disagrees with `secretKey`, show a blocking error banner and refuse to initialize checkouts until fixed.

### 3.2 Payments Overview Page (`paystack-dashboard`)
The home screen for anyone checking on money today:
- **Revenue Snapshot Cards** (grouped per currency so NGN and USD are never summed together): Today, Last 7 days, Last 30 days, and Refunded.
- **Needs Attention Queue**: stale `pending` payments (older than 30 minutes) and recent `failed` payments, with one-click **Verify** buttons.
- **Recent Payments Table**: searchable by email, customer name, reference, or linked record; filterable by status (`pending`, `success`, `failed`, `abandoned`, `partially_refunded`, `refunded`), currency, channel (`card`, `bank_transfer`, `ussd`, `mobile_money`, `qr`), and date range.
- **Quick Actions**: **Create Payment Link**, **Refresh / Reconcile Pending**, and **Webhook Status** badge linking straight to recent webhook deliveries.

### 3.3 In-Context Payment Panel on Linked Records
For every collection linked via plugin options (for example `orders`, `invoices`, `bookings`, or `form-builder_submissions`), the plugin injects a **Payment** panel in the record view:
- Shows current payment status badge, formatted amount, currency, channel, customer email, paid timestamp, and Paystack reference (with copy button).
- Lists all payment attempts and refunds associated with that record.
- Provides one-click admin actions right on the record:
  - **Verify with Paystack** (`paystack.verify`) — queries Paystack's verify API and syncs the ledger and linked record status.
  - **Issue Refund** (`paystack.refund`) — opens a confirmation modal supporting full or partial refund, amount validation (cannot exceed remaining refundable balance), and a required internal/customer note.
  - **Create / Copy Payment Link** (`paystack.createLink`) — generates a shareable checkout URL tied to that record's amount and ID.

### 3.4 No-Code Payment Links & Offers (`paystack_offers`)
Labeled **Payment Links & Offers** in Admin so the same record powers both shareable links *and* in-app checkout popups, paywalls, forms, and upsells — without asking a developer:
- Fixed amount, preset amounts (e.g. donations/tips), or customer-entered amount (with optional min/max).
- Currency selector (`NGN`, `USD`, `GBP`, `EUR`, `KES`, `GHS`, `ZAR`).
- Default checkout mode: **In-app popup** (`popup`, default) or **Hosted redirect** (`redirect`).
- Post-payment **fulfillment**: `none`, `message` (custom confirmation copy), `download` (digital asset unlocked after server verification), `redirect` (custom success URL), or `unlock_record` (updates a linked record).
- Optional **upsell offer** (`upsellOffer` relation to another `paystack_offers` item) shown right after payment succeeds so the customer can accept a follow-up offer in-app without re-entering their details.
- Optional expiry date, usage limit, and metadata tags.
- One-click **Copy Link**, **Copy Embed**, and **Active / Paused** toggle.
- Every completed payment automatically links back to the offer that created it, showing total collected and payment count.

### 3.5 No-Code Page Blocks
Editors can drop payment UI straight into page builders:
- **`paystack_button`**: Pay Now button referencing a `paystack_offers` entry (or inline fixed item), with `mode: "popup" | "redirect"`, customizable label, and button style.
- **`paystack_pricing_table`**: displays `paystack_plans` side by side with billing interval, features list, and direct in-app checkout buttons.
- **`paystack_paywall`**: wraps gated content or a digital download behind a `paystack_offers` item and unlocks it in place once payment is verified.

### 3.6 Subscriptions (`paystack_plans`, `paystack_subscriptions`)
For recurring memberships, retainers, or SaaS plans:
- View Paystack plans synced into Dyrected (name, amount, currency, interval, active subscriber count).
- View subscribers with status (`active`, `non-renewing`, `attention`, `completed`, `cancelled`), next payment date, and payment history.
- Actions to **Cancel at period end** or **Sync from Paystack**.

### 3.7 Settings & Webhook Health (`paystack_settings`, `paystack_webhook_events`)
Makes setup and troubleshooting self-service:
- Shows **Test / Live** badge, enabled currencies, default success/cancel redirect URLs, and whether webhook signature verification is active.
- Displays the exact **Webhook URL** (`/api/webhooks/paystack/webhook`) with a one-click copy button so the admin can paste it into Paystack Dashboard → Settings → API Keys & Webhooks.
- Lists recent webhook deliveries (`event`, `reference`, `receivedAt`, `signatureStatus`, `processingStatus`, `error`) so an admin can immediately tell whether payments are syncing or failing — without reading server logs.

---

## 4. In-App Checkout Modes (No Forced Redirect)

Redirecting a visitor away from your site kills context — especially right after someone completes a quiz, submits a form, or reads a gated preview. `@dyrected/plugin-paystack` treats **in-app payment as the default** while still keeping hosted links available as a fallback and sharing channel.

### 4.1 Server-Initialized In-App Popup (Default)
Uses Paystack Inline (`PaystackPop.resumeTransaction(access_code)`) backed by a server-created transaction so **prices can never be tampered with** and **card data never touches Dyrected**:

1. **Initialize on the server:** The frontend calls `POST /api/webhooks/paystack/checkout` with the offer slug (or linked record) and the customer's email (often already captured from the form or quiz).
2. **Validate & lock the price:** The server validates amount/currency/eligibility, inserts a `pending` row in `paystack_payments`, calls Paystack `POST /transaction/initialize`, and returns `{ accessCode, authorizationUrl, reference }`.
3. **Open in-app modal:** The frontend opens Paystack's checkout modal **directly over the current page** using `accessCode` (`mode: "popup"`). The visitor stays on the quiz result, form, or portal with all page state preserved.
4. **Verify & fulfill in place:** When Paystack fires `onSuccess`, the frontend calls `GET /api/webhooks/paystack/verify?reference=...` to confirm server-side, updates the UI immediately (unlocking the report, download, receipt, or next upsell), and lets the webhook act as the guaranteed background source of truth.

### 4.2 Checkout Presentation Modes

| Mode | How it works | Best for |
| --- | --- | --- |
| **`popup`** *(default for web apps)* | Opens Paystack Inline modal over the current page using server-returned `accessCode`. Zero PCI scope; page state stays intact. | Quiz result upsells, paid forms, gated content/downloads, client portals, checkout overlays. |
| **`redirect`** | Sends the browser to Paystack's hosted `authorizationUrl` and returns to `successUrl` with `?reference=...`. | Links shared on WhatsApp/email, QR codes, invoices, and automatic fallback if a browser blocks the modal. |
| **`returning`** *(Phase 3, opt-in)* | Charges a customer's previously authorized reusable card (`authorization.reusable === true`) after explicit user confirmation (*"Charge Visa •••• 4242 for ₦15,000?"*). | One-click post-purchase upsells and instant upgrades for logged-in or freshly paid customers. |

> **Important:** `returning` mode never auto-charges silently. It always displays the card last4, exact amount, and requires an explicit click from the customer.

---

## 5. Money-Collection Scenarios

The plugin is designed so both everyday admins (configuring offers in Admin) and developers (embedding client helpers) can support every common way businesses collect money — **without forcing a redirect to a Paystack link**.

| Scenario | Customer flow (in-app) | How the admin configures it |
| --- | --- | --- |
| **Paid form submission** | Visitor fills a Form Builder form → submits → Paystack popup opens immediately with email pre-filled → on success, submission flips to `paid` and shows confirmation. | Link a form to a `paystack_offers` item (fixed fee or option-based price). |
| **Quiz / questionnaire result upsell** | Visitor finishes a free quiz → sees tailored result/score on the result page → clicks *"Unlock Full Report (₦5,000)"* → popup opens with quiz email pre-filled → full report/PDF/booking unlocks **on the exact same result page**. | Create an offer per result tier or segment with `fulfillmentType: "download"` or `"message"`. Map quiz result tiers to offers. |
| **Order bump & post-purchase upsell** | Right after a successful payment, the confirmation view presents a secondary offer (e.g. *"Add priority review for ₦10,000"*) → paid in-app with no re-entering email/details (popup or `returning` auth in Phase 3). | Set `upsellOffer` on the primary `paystack_offers` entry. |
| **Invoice, booking & partial deposit** | Client opens an invoice/booking link or portal screen → pays the full balance or a deposit (e.g. 50%) in-app → record updates balance/status automatically. | Map `invoices`/`bookings` in `targetCollections`; click **Create Payment Link** or let the portal call `checkout` against the record ID. |
| **Gated content / digital downloads / paywall** | Visitor previews an article, template, or resource → `<PaystackPaywall />` prompts for payment → in-app popup completes → content or signed download link unlocks immediately. | Attach a `paystack_offers` item with `fulfillmentType: "download"` or wrap content with the `paystack_paywall` block. |
| **Donations, tips & pay-what-you-want** | Visitor picks a preset button (`₦2,000` / `₦5,000` / `₦10,000`) or enters a custom amount → pays in-app without leaving the page. | Set `amountType: "customer"`, optional `presetAmounts`, `minAmount`, and `maxAmount` on the offer. |
| **Recurring subscriptions & memberships** | Visitor picks a monthly/annual plan from a pricing table → completes first payment in-app → subscription status and renewal date appear in Admin. | Sync plans in `paystack_plans` and place a `paystack_pricing_table` block or button on the page. |
| **Multi-item cart / dynamic order total** | Storefront creates an `orders` record → calls `checkout` with `targetCollection: "orders"` and `targetId` → server reads the authoritative total from the database (never from the browser) and returns `accessCode`. | Map `orders` in `targetCollections` with `amountField`, `currencyField`, `emailField`, and `statusField`. |

### 5.1 In-App Client Usage Examples (`@dyrected/plugin-paystack/client`)

#### Post-quiz result page upsell (popup, no redirect)
```tsx
import { usePaystackCheckout } from "@dyrected/plugin-paystack/client";

export function QuizResultUpsell({ email, submissionId, offerSlug }: Props) {
  const { start, status, error, payment } = usePaystackCheckout({ mode: "popup" });

  if (status === "paid") {
    return <FullReportView reference={payment!.reference} />;
  }

  return (
    <div>
      <h3>Unlock your full personalized report</h3>
      <button
        disabled={status === "initializing" || status === "open" || status === "verifying"}
        onClick={() =>
          start({
            offerSlug,
            email,
            targetCollection: "quiz_submissions",
            targetId: submissionId,
          })
        }
      >
        {status === "verifying" ? "Confirming payment…" : "Unlock for ₦5,000"}
      </button>
      {error && <p>{error}</p>}
    </div>
  );
}
```

#### Gated content / digital download
```tsx
import { PaystackPaywall } from "@dyrected/plugin-paystack/client";

<PaystackPaywall
  offerSlug="wedding-checklist-pack"
  mode="popup"
  preview={<p>Includes budget planner, vendor tracker, and timeline template.</p>}
>
  <DownloadChecklistButton />
</PaystackPaywall>
```

---

## 6. Plugin Contract & Technical Architecture (`pluginApi: 1`)

### 6.1 Package Layout
```json
{
  "name": "@dyrected/plugin-paystack",
  "exports": {
    ".": "./dist/index.js",
    "./admin": "./dist/admin.js",
    "./client": "./dist/client.js"
  },
  "keywords": ["dyrected-plugin"],
  "dyrected": {
    "plugin": true,
    "pluginApi": 1,
    "export": "paystackPlugin",
    "cloud": "compatible"
  }
}
```

- **`.`** — server-safe plugin factory (`definePlugin`), zero React/DOM imports, zero Node built-ins.
- **`./admin`** — `AdminComponents` default export with keys prefixed `paystack.`. No Node built-ins.
- **`./client`** — lightweight storefront helpers (`usePaystackCheckout()`, `<PaystackButton />`, `<PaystackPaywall />`, `<PaystackPricingTable />`, `startPaystackCheckout()`).

### 6.2 Registration Example

```ts
import { definePlugin } from "@dyrected/core";
import type { PluginOptionField } from "@dyrected/core";

export interface LinkedCollectionMapping {
  collection: string;
  amountField?: string;
  currencyField?: string;
  emailField?: string;
  statusField?: string;
  paidStatusValue?: string;
  refundedStatusValue?: string;
}

export interface PaystackPluginOptions {
  /** Secret key (`sk_test_...` or `sk_live_...`), or a `{ $secret }` reference on Cloud. */
  secretKey?: string | { $secret: string };
  /** Public key (`pk_test_...` or `pk_live_...`). Used for mode consistency checks and optional inline checkout. */
  publicKey?: string;
  /** Default ISO currency code when a link or record does not specify one. */
  defaultCurrency?: "NGN" | "USD" | "GBP" | "EUR" | "KES" | "GHS" | "ZAR";
  /** Collections that receive the in-context Payment panel and automatic status updates. */
  targetCollections?: LinkedCollectionMapping[];
  /** Allowed redirect origins after checkout completes. */
  allowedRedirectOrigins?: string[];
  /** Optional webhook IP allowlist override. */
  webhookAllowIps?: string[];
  /** Hours to look back when reconciling stale pending payments. Default: 24. */
  reconcileLookbackHours?: number;
}

export const paystackOptionsSchema: PluginOptionField[] = [
  { name: "secretKey", type: "text", label: "Paystack Secret Key", required: true, secret: true },
  { name: "publicKey", type: "text", label: "Paystack Public Key" },
  {
    name: "defaultCurrency",
    type: "select",
    label: "Default Currency",
    options: ["NGN", "USD", "GBP", "EUR", "KES", "GHS", "ZAR"],
    defaultValue: "NGN",
  },
  {
    name: "reconcileLookbackHours",
    type: "number",
    label: "Reconcile Lookback (hours)",
    defaultValue: 24,
  },
  {
    name: "targetCollections",
    type: "object",
    many: true,
    label: "Linked Collections",
    fields: [
      { name: "collection", type: "text", label: "Collection slug", required: true },
      { name: "amountField", type: "text", label: "Amount field (minor units)" },
      { name: "currencyField", type: "text", label: "Currency field" },
      { name: "emailField", type: "text", label: "Customer email field" },
      { name: "statusField", type: "text", label: "Status field to update" },
      { name: "paidStatusValue", type: "text", label: "Value when paid", defaultValue: "paid" },
      { name: "refundedStatusValue", type: "text", label: "Value when refunded", defaultValue: "refunded" },
    ],
  },
];

export const paystackPlugin = definePlugin<PaystackPluginOptions>((options) => ({
  name: "paystack",
  pluginApi: 1,
  requires: { core: "^2.32.0" },
  optionsSchema: paystackOptionsSchema,
  adminEntry: "@dyrected/plugin-paystack/admin",

  permissions: {
    egress: ["api.paystack.co"],
    collections: {
      write: [
        "paystack_payments",
        "paystack_refunds",
        "paystack_offers",
        "paystack_plans",
        "paystack_subscriptions",
        "paystack_webhook_events",
      ],
    },
    secrets: ["PAYSTACK_SECRET_KEY"],
    endpoints: ["paystack/checkout", "paystack/verify", "paystack/webhook", "paystack/fulfillment"],
  },

  config(cfg, ctx) {
    // Registers globals, collections, linked-collection panels/hooks, endpoints, actions, tasks, blocks, and pages.
    return ctx.compose(
      cfg,
      ctx.addGlobal(paystackSettings),
      ctx.addCollection(paystackPayments),
      ctx.addCollection(paystackRefunds),
      ctx.addCollection(paystackOffers),
      ctx.addCollection(paystackPlans),
      ctx.addCollection(paystackSubscriptions),
      ctx.addCollection(paystackWebhookEvents),
      ctx.addBlock(paystackButtonBlock),
      ctx.addBlock(paystackPricingTableBlock),
      ctx.addBlock(paystackPaywallBlock),
      ctx.addEndpoint(checkoutEndpoint),
      ctx.addEndpoint(verifyEndpoint),
      ctx.addEndpoint(webhookEndpoint),
      ctx.addEndpoint(fulfillmentEndpoint),
      ctx.addTask(reconcileTask),
      ctx.addPage({ slug: "paystack-dashboard", label: "Payments", component: "paystack.dashboard" }),
      ctx.addNavigation({ slug: "paystack-payments", label: "Payments" }),
    );
  },
}));
```

> **Note:** On Dyrected Cloud, `secretKey` is stored as a `{ $secret }` reference and resolved at request/task time through `ctx.resolveSecret(options.secretKey)`. It is never baked into the config bundle.

### 6.3 Collections & Globals

| Slug | Kind | Purpose | Key Fields | Access Policy |
| --- | --- | --- | --- | --- |
| `paystack_settings` | Global | Everyday-admin settings & health | `defaultCurrency`, `defaultCheckoutMode` (`popup`/`redirect`), `successUrl`, `cancelUrl`, `enableAutoReconcile`, `lastWebhookAt`, `lastReconcileAt` | Admin read/update; never exposes secret keys. |
| `paystack_payments` | Collection | Immutable ledger of payment attempts | `reference` (unique), `paystackTransactionId`, `status`, `amount` (integer minor units), `refundedAmount` (integer minor units), `currency`, `mode` (`test`/`live`), `channel`, `customerEmail`, `customerName`, `fees`, `paidAt`, `offer` (relation to `paystack_offers`), `targetCollection`, `targetId`, `gatewayResponse`, `metadata` (JSON) | Admin read; server/webhook/action writes only. No public list access (PII protection). |
| `paystack_refunds` | Collection | Audit trail of refunds | `payment` (relation to `paystack_payments`), `paystackRefundId` (unique), `amount`, `currency`, `status` (`pending`/`processed`/`failed`), `reason`, `requestedBy`, `processedAt` | Admin read; created via `paystack.refund` action or webhook sync. |
| `paystack_offers` | Collection | Payment Links & Offers (powers links, popups, paywalls, forms & upsells) | `slug` (unique), `title`, `description`, `amountType` (`fixed`/`customer`), `amount`, `presetAmounts` (number array), `minAmount`, `maxAmount`, `currency`, `checkoutMode` (`popup`/`redirect`), `fulfillmentType` (`none`/`message`/`download`/`redirect`/`unlock_record`), `successMessage`, `downloadAsset` (media upload), `successUrl`, `upsellOffer` (relation to `paystack_offers`), `active`, `expiresAt`, `maxUses`, `usesCount`, `paystackUrl` | Admin CRUD; public read limited to non-PII display fields for active offers (never exposes raw `downloadAsset` URL before payment verification). |
| `paystack_plans` | Collection | Recurring plans mirrored from Paystack | `planCode` (unique), `name`, `description`, `amount`, `currency`, `interval`, `features` (array), `active` | Admin CRUD; public read of active plans for pricing tables. |
| `paystack_subscriptions` | Collection | Recurring subscriber state | `subscriptionCode` (unique), `plan` (relation), `customerEmail`, `status`, `nextPaymentDate`, `authorizationLast4`, `authorizationBank`, `cancelledAt` | Admin read/manage only; no public access. |
| `paystack_webhook_events` | Collection | Webhook delivery log & troubleshooting | `eventKey` (unique), `event`, `reference`, `signatureValid`, `processingStatus` (`processed`/`ignored`/`failed`), `error`, `receivedAt`, `payloadSummary` | Admin read only; written by webhook endpoint. Redacts sensitive fields before storing. |

### 6.4 Endpoints (`ctx.addEndpoint`)

All endpoints are served under `/api/webhooks/paystack/...` and follow Dyrected's `EndpointConfig` contract.

1. **`POST /api/webhooks/paystack/webhook`**
   - Uses Dyrected's native HMAC verifier:
     ```ts
     verify: {
       type: "hmac",
       secret: "PAYSTACK_SECRET_KEY",
       header: "x-paystack-signature",
       algorithm: "sha512",
       encoding: "hex",
     }
     ```
   - Sets `allowIps` when `options.webhookAllowIps` is provided.
   - Uses `idempotencyKey` derived from `(event, data.id ?? data.reference, data.status)` so retried deliveries return the original answer without re-running side effects.
   - Handles key events:
     - `charge.success` → verifies amount/currency match expected payment (if pre-created), marks `paystack_payments.status = "success"`, updates linked collection status if mapped, increments `paystack_offers.usesCount`.
     - `charge.failed` → marks attempt failed with human-readable `gatewayResponse`.
     - `refund.processed` / `refund.failed` → reconciles `paystack_refunds` and updates `paystack_payments.refundedAmount` and status (`partially_refunded` / `refunded`).
     - `subscription.create`, `subscription.disable`, `subscription.not_renew`, `invoice.payment_failed` → updates `paystack_subscriptions`.
   - Always records a summary row in `paystack_webhook_events` for admin visibility.

2. **`POST /api/webhooks/paystack/checkout`**
   - Validates request against a `paystack_offers` slug, a `paystack_plans` code, or a mapped linked record (never trusts a client-supplied amount when a fixed price exists on the server).
   - Accepts optional `email`, `targetCollection`, `targetId`, and `metadata` so forms, quizzes, and portals can pre-fill checkout seamlessly.
   - Checks Test/Live key consistency, offer expiry/usage caps, and allowed redirect origins.
   - Creates a `pending` row in `paystack_payments` with a unique `reference`, calls `https://api.paystack.co/transaction/initialize`, and returns `{ accessCode, authorizationUrl, reference }`:
     - `accessCode` powers the in-app Paystack Inline popup (`mode: "popup"`).
     - `authorizationUrl` powers hosted redirect links (`mode: "redirect"`) and popup-blocked fallbacks.

3. **`GET /api/webhooks/paystack/verify?reference=...`**
   - Safe confirmation lookup for both in-app popups (`onSuccess`) and redirect return pages.
   - Rate-limited; returns non-PII status summary (`status`, `reference`, `amount`, `currency`, `paidAt`) plus public fulfillment info (`fulfillmentType`, `successMessage`, `upsellOfferSlug`) — never raw Paystack responses or customer metadata.
   - If the local record is still `pending`, performs a server-side check against `GET https://api.paystack.co/transaction/verify/:reference` so the customer sees confirmation immediately even if the webhook is delayed by a few seconds.

4. **`GET /api/webhooks/paystack/fulfillment?reference=...`**
   - Verifies the referenced payment has `status === "success"` (and matches an offer with `fulfillmentType: "download"` or unlocked content).
   - Returns the gated asset URL (short-lived signed URL when using cloud storage) or streams the download, ensuring unpaid visitors can never guess a file link directly.

### 6.5 Admin Actions (`ctx.addAction`) & Scheduled Tasks (`ctx.addTask`)

- **`paystack.verify`**: queries Paystack's verify API for a payment reference, updates `paystack_payments` and any linked collection record, and returns a plain-English result (*"Confirmed paid — ₦25,000 via bank transfer"* or *"Still pending at Paystack"*).
- **`paystack.refund`**: validates remaining refundable balance (`amount - refundedAmount`), requires an authenticated admin with refund permission, calls `POST https://api.paystack.co/refund`, records `paystack_refunds`, and updates `paystack_payments` and linked collection status.
- **`paystack.createLink`**: creates a checkout link from a linked record (e.g. an invoice) pre-filled with its amount, currency, and customer email.
- **`paystack.syncPlans`**: pulls active plans from `GET https://api.paystack.co/plan` into `paystack_plans`.
- **`paystack:reconcile`** (background task): scans `paystack_payments` stuck in `pending` within `reconcileLookbackHours`, calls Paystack's verify endpoint with bounded concurrency, and updates any missed webhook transitions. Records `lastReconcileAt` on `paystack_settings`.

### 6.6 Admin Components (`@dyrected/plugin-paystack/admin`)

All component keys are namespaced under `paystack.`:

```ts
export default {
  pages: {
    "paystack.dashboard": PaymentsDashboardPage,
  },
  fields: {
    "paystack.amountField": MinorUnitAmountField,
    "paystack.paymentPanel": LinkedPaymentPanel,
    "paystack.webhookHealth": WebhookHealthCard,
  },
  forms: {
    "paystack.refundForm": RefundConfirmationForm,
  },
};
```

- `paystack.amountField`: lets admins type `25000.00` in major units while storing `2500000` integer minor units (prevents off-by-100x mistakes!).
- `paystack.paymentPanel`: embedded status card + Verify / Refund / Copy Link actions for linked collections.
- `paystack.webhookHealth`: shows copyable webhook URL, last successful delivery timestamp, and recent failed events.
- `paystack.refundForm`: shows paid amount, previously refunded amount, max refundable amount, reason input, and explicit confirmation button.

---

## 7. Ecosystem Composability

### 7.1 With `@dyrected/plugin-notifications`
When payments change status, linked collection updates run through normal Dyrected hooks (never bypassing hooks), so `@dyrected/plugin-notifications` can automatically send:
- **Customer receipt** (email/WhatsApp) on `success`.
- **Internal alert** (Slack/Telegram) when a payment succeeds or fails.
- **Refund confirmation** when `paystack.refund` completes.

### 7.2 With `@dyrected/plugin-form-builder`

**No Visual Flows dependency:** Standard paid forms (*submit → pay via popup or payment link → mark paid → send receipt via `@dyrected/plugin-notifications`*) work directly between `@dyrected/plugin-form-builder` and `@dyrected/plugin-paystack`. You do **not** need the Visual Flows engine ([visual-flows-and-automations-spec.md](./visual-flows-and-automations-spec.md)) for paid form submissions — Flows are only needed later for arbitrary multi-step branching automations (e.g., *if `budget > 500k` → create Project + spawn 5 Tasks + email sales*).

#### No-code pairing (`ctx.extendCollection`)
When `form-builder_forms` is present in the config, `@dyrected/plugin-paystack` can optionally:
- Extend `form-builder_forms` via `ctx.extendCollection` with a `paystackOffer` relationship field (pointing to `paystack_offers`).
- Register `form-builder_submissions` in `targetCollections` so every submission gets the in-context `paystack.paymentPanel` and automatic `statusField` updates (e.g., `pending` → `paid` / `refunded`).

Editors then simply pick a `paystack_offers` entry on any form in Admin — zero custom backend code required.

#### Two post-submission checkout flows
1. **In-app popup (default):**
   ```tsx
   <FormBlock
     formId="workshop-registration"
     onSuccess={({ submissionId }) =>
       start({
         offerSlug: "workshop-seat",
         email: capturedEmail,
         targetCollection: "form-builder_submissions",
         targetId: submissionId,
       })
     }
   />
   ```
   Opens Paystack Inline directly over the page with the visitor's email pre-filled, verifies server-side on `onSuccess`, flips `form-builder_submissions` to `paid`, and keeps all page state intact.
2. **Hosted payment link redirect:**
   - **Client-driven:** After `onSuccess({ submissionId })`, call `POST /api/webhooks/paystack/checkout` with `mode: "redirect"` and navigate to the returned `authorizationUrl`.
   - **Server-driven:** In the form builder's `onSubmit` hook, initialize the Paystack transaction server-side and return `{ redirectUrl: authorizationUrl }` so `<FormBlock />` sends the visitor straight to the generated payment link automatically.

#### Small prerequisites in `@dyrected/plugin-form-builder`
Before shipping Phase 2's Form Builder pairing, add two lightweight hooks to `@dyrected/plugin-form-builder`:
1. **Return `submissionId` on `SubmissionResult`** — change the success payload from `{ ok: true, message, redirectUrl? }` to `{ ok: true, submissionId, message, redirectUrl? }` so Paystack checkout can link `targetCollection: "form-builder_submissions"` and `targetId: submissionId`.
2. **Allow `onSubmit` to return `{ redirectUrl?: string }`** — lets server-side checkout initialization return a generated Paystack `authorizationUrl` directly to `<FormBlock />` without custom frontend redirect glue.

### 7.3 With Dyrected Templates
Turnkey templates (**AgencyOS**, **WeddingOS**, **Ecommerce**) can bundle `@dyrected/plugin-paystack` with pre-configured `targetCollections` (e.g. `invoices`, `tickets`, `orders`), giving new sites a working admin payment console immediately after entering a Paystack key.

---

## 8. Security, Idempotency & Edge Cases

1. **Webhook signature verification.** Verified over `rawBody` using HMAC-SHA512 before trusting any payload field. Unsigned or invalid signatures return `401` and are logged as `signatureValid: false` (with payload truncated/redacted).
2. **Amount & currency tampering guard.** On `charge.success`, verify that `data.amount` and `data.currency` match the expected `paystack_payments` row created server-side. If they differ, mark the payment for manual review and do **not** flip the linked record to `paid`.
3. **Out-of-order & duplicate events.** Because `paystack_payments.reference` is unique and `refund.processed` transitions never downgrade a `refunded` record back to `success`, repeated or delayed webhooks are safe.
4. **Partial refunds & race protection.** Track `refundedAmount` as the sum of non-failed `paystack_refunds` rows. Reject refund requests that exceed `amount - refundedAmount`.
5. **Redirect URL validation.** Only accept `successUrl` / `cancelUrl` values matching `allowedRedirectOrigins` (or the app's own origin) to prevent open redirects.
6. **Gated fulfillment safety.** `downloadAsset` files are never returned in public `paystack_offers` reads; they are served only through `paystack/fulfillment` after verifying `status === "success"`.
7. **Secret isolation.** Never expose `secretKey` in collection reads, globals, client bundles, error messages, or webhook event summaries. On Cloud, `secretKey` is strictly resolved via `ctx.resolveSecret`.
8. **Mode mismatch guard.** Refuse checkout initialization and surface a clear admin banner if `publicKey` and `secretKey` mix `test` and `live` prefixes.
9. **Role-based permissions.** Separate read access (`payments.view`) from money-moving actions (`payments.refund`, `payments.manageOffers`) so support staff can verify payments without being able to issue refunds unless granted permission.

---

## 9. Phased Rollout Plan

### Phase 1 — Core Everyday-Admin MVP & In-App Popup
- `paystack_settings`, `paystack_payments`, `paystack_refunds`, `paystack_webhook_events`.
- `paystack/webhook` (HMAC-SHA512 + idempotency), `paystack/checkout` (returns `{ accessCode, authorizationUrl, reference }`), `paystack/verify`.
- Basic `@dyrected/plugin-paystack/client` `usePaystackCheckout()` supporting `mode: "popup"` (default) and `mode: "redirect"` fallback.
- `paystack.verify` and `paystack.refund` (full & partial) actions.
- Payments Overview dashboard (`paystack-dashboard`), Test/Live banner, minor-unit amount field, and Webhook Health card.

### Phase 2 — Offers, Fulfillment, Upsells, Paywall & Linked Panels
- `paystack_offers` (Payment Links & Offers) with preset/custom amounts, `fulfillmentType` (`none`/`message`/`download`/`redirect`/`unlock_record`), `upsellOffer`, expiry, and usage caps.
- `paystack/fulfillment` endpoint for verified digital downloads and gated unlocks.
- In-context `paystack.paymentPanel` injected into `targetCollections` with automatic `statusField` updates and `paystack.createLink` action.
- `paystack_button` and `paystack_paywall` blocks plus `<PaystackPaywall />` client component.
- Form Builder integration: optional `ctx.extendCollection("form-builder_forms", ...)` `paystackOffer` link, `form-builder_submissions` target mapping, plus the `@dyrected/plugin-form-builder` prerequisites (returning `submissionId` on `SubmissionResult` and allowing `onSubmit` to return `{ redirectUrl }`) for popup and hosted payment-link flows (plus quiz result upsells).

### Phase 3 — Recurring, Reusable-Auth Upsells & Reconciliation
- `paystack_plans` and `paystack_subscriptions` collections + `paystack.syncPlans` action + cancel/manage UI.
- `paystack_pricing_table` page block.
- Opt-in `returning` checkout mode (explicitly confirmed one-click post-purchase upsells when `authorization.reusable === true`).
- `paystack:reconcile` scheduled background task for missed webhooks.
- Published integration recipe for `@dyrected/plugin-notifications`.
