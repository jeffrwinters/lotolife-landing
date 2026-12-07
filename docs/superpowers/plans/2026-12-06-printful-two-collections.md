# Printful Two Collections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Offer LOTO Life and MWBP collections with a secure, tested checkout and draft fulfillment integration.

**Architecture:** Preserve GitHub Pages. Add a Worker API backed by D1, Stripe-hosted Checkout and Printful manual/API store integration. Unverified catalog entries and unconfigured deployments stay closed to payment.

**Tech Stack:** Browser JavaScript, typed Worker ES modules, D1 SQLite, Stripe SDK, Node test runner, Wrangler, TypeScript checking.

**Spec:** docs/superpowers/specs/2026-12-06-printful-two-collections-design.md

## Global Constraints

- Offer both brands with stable product IDs and combined brand/category/search filtering.
- Production artwork, garment mapping and price approval precede sellability.
- Backend owns prices, quantities, shipping and payment verification.
- Draft fulfillment only; never automatically confirm a Printful order.
- Preserve dealer and party previews. No secrets in frontend/git/logs.
- Keep legacy BigCommerce store unchanged; isolate new implementation.

## Review Focus

- Concurrent payment notifications and timeout retries must not duplicate orders.
- Stale quotes or changed variants must fail before payment where detectable.
- Client price, ID, destination and quantity tampering must fail closed.
- Public order lookup must not disclose names, email or delivery address.
- Service failures after payment must remain recoverable and visible to operator.

### Task 1: Catalog and storefront

**Files:** shared/catalog.js, commerce.js, commerce.css, app.js, index.html, tests/catalog.test.js, tests/storefront.test.js.

**Interfaces:** publicCatalog(catalog) returns sanitized public products; filterProducts(products,{brand,category,search}) returns matching products. Stable IDs match existing app favorites. Frontend uses configurable API origin, GET /api/catalog, POST /api/quote and POST /api/checkout; order status uses a random capability.

- [x] Write failing tests for combined filters, preserved LOTO IDs, MWBP listings and refusal of incomplete approvals/mappings.
- [x] Run node --test tests/catalog.test.js tests/storefront.test.js; expect missing module/behavior failures.
- [x] Implement catalog model and both collection filters, preserve favorites, add cart/address/quote/checkout and status UI with safe text rendering.
- [x] Run tests and browser checks: combined filtering, dialog keyboard behavior, unavailable products, mobile layout.
- [x] Commit catalog and storefront.

### Task 2: Checkout and payment processing

**Files:** worker/index.ts, worker/catalog.ts, worker/store.ts, worker/providers.ts, worker/service.ts, migrations/0001_orders.sql, wrangler.jsonc, tests/checkout.test.js, tests/helpers.js.

**Interfaces:** createService({store,providers,catalog,config}) exposes quote(input), checkout(quoteId), receivePayment(session), reconcile(). D1Store persists immutable order snapshots, session IDs and payment/fulfillment states with conditional SQL leases. Providers expose Printful validation/shipping/draft retrieval and Stripe session/customer creation and retrieval.

- [x] Write and run failing tests for tampered inputs, unsupported destinations, stale quotes, unpaid/canceled sessions, signature rejection, repeated/concurrent events and quote/session retries.
- [x] Implement bounded requests, strict CORS, server pricing, live variant checks and shipping quote, immutable recipient, Stripe automatic tax with customer shipping address, verified webhook, rate limits and capability-protected status.
- [x] Use real SQLite for D1 SQL behavior tests; use external-provider fixtures only at network boundary.
- [x] Run npm test; expect green. Generate Worker types, run npm run check and npm run build:api.
- [x] Commit checkout/backend.

### Task 3: Recovery and operating handoff

**Files:** worker/service.js, worker/index.js, tests/recovery.test.js, commerce/README.md, commerce/catalog-overrides.example.json, .github/workflows/commerce-checks.yml.

**Interfaces:** scheduled reconcile checks pending Stripe sessions, retries paid submissions by external ID, polls Printful state/shipments, surfaces action-required states; authenticated operator endpoint lists redacted attention items.

- [x] Write/run failing tests for accepted-but-timed-out Printful submissions, missing webhook recovery, split shipments, provider outages and unauthorized operator access.
- [x] Implement retry leases, external ID reconciliation, monotonic payment state and operator attention monitoring; never confirm or refund automatically.
- [x] Document exact account/configuration steps, secret names, catalog activation, staged payment tests, manual release and rollback.
- [x] Run complete tests, syntax/types, local migration and Worker dry build, and responsive browser checks.
- [x] Request a fresh whole-branch review, fix material findings with regression tests, commit all verified work. Report credential and launch gates accurately.


### Approved staging setup follow-through — December 6, 2026

- Installed the four approved secrets only in staging; operator recovery copy is Git-ignored.
- Imported two approved products through a bounded authenticated read endpoint, pinned fifteen garment/artwork fingerprints, and added actual mockups and approved prices.
- Added explicit clothing tax classification to immutable quotes and Stripe line items. Saved the head office privately in Stripe; did not assert unconfirmed registration status.
- Published same-origin staging storefront with public asset allowlist, automatic rebuild, test banner and noindex. Production is unchanged.
- Independent review found selected-color/mockup mismatch and possible stale assets. Fixed both with regression coverage and an automatically rebuilt deployment. Updated readiness records. No deferred technical review findings.
- Verified 52 tests, strict type/syntax checks and staging deployment. Test payment reached Printful draft 193117919. Signed completion event replay returned 200 and preserved one draft. Checked desktop/390px/320px; physical Safari remains a launch check.
- Launch gates: owner Stripe activation and tax registration confirmation, customer policies/support/notifications, production resources/live credentials and final deployment. Final Printful costs and delivery estimates require manual review; application never confirms fulfillment.


### Stripe account separation

Owner confirmed Anchorrides is unrelated to LOTO Life and explicitly requested disconnection. Disabled and deployed staging checkout; removed both Stripe Worker secrets; expired only the LOTO staging restricted key and disabled only its test webhook in Anchorrides. Preserved products, prices, original order evidence and all unrelated credentials. Separate LOTO Life account creation/verification requires owner handoff; fresh test connection and retest remain pending.
