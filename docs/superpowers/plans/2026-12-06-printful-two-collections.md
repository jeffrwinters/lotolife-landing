# Printful Two Collections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Offer LOTO Life and MWBP collections with a secure, tested checkout and draft fulfillment integration.

**Architecture:** Preserve GitHub Pages. Add a Worker API backed by D1, Stripe-hosted Checkout and Printful manual/API store integration. Unverified catalog entries and unconfigured deployments stay closed to payment.

**Tech Stack:** Browser JavaScript, Worker ES modules, D1 SQLite, Stripe SDK, Node test runner, Wrangler, TypeScript checking.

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

- [ ] Write failing tests for combined filters, preserved LOTO IDs, MWBP listings and refusal of incomplete approvals/mappings.
- [ ] Run node --test tests/catalog.test.js tests/storefront.test.js; expect missing module/behavior failures.
- [ ] Implement catalog model and both collection filters, preserve favorites, add cart/address/quote/checkout and status UI with safe text rendering.
- [ ] Run tests and browser checks: combined filtering, dialog keyboard behavior, unavailable products, mobile layout.
- [ ] Commit catalog and storefront.

### Task 2: Checkout and payment processing

**Files:** worker/index.js, worker/catalog.js, worker/store.js, worker/providers.js, worker/service.js, migrations/0001_orders.sql, wrangler.jsonc, tests/checkout.test.js, tests/helpers.js.

**Interfaces:** createService({store,providers,catalog,config}) exposes quote(input), checkout(quoteId), receivePayment(session), reconcile(). D1Store persists immutable order snapshots, session IDs and payment/fulfillment states with conditional SQL leases. Providers expose Printful validation/shipping/draft retrieval and Stripe session/customer creation and retrieval.

- [ ] Write and run failing tests for tampered inputs, unsupported destinations, stale quotes, unpaid/canceled sessions, signature rejection, repeated/concurrent events and quote/session retries.
- [ ] Implement bounded requests, strict CORS, server pricing, live variant checks and shipping quote, immutable recipient, Stripe automatic tax with customer shipping address, verified webhook, rate limits and capability-protected status.
- [ ] Use real SQLite for D1 SQL behavior tests; use external-provider fixtures only at network boundary.
- [ ] Run npm test; expect green. Generate Worker types, run npm run check and npm run build:api.
- [ ] Commit checkout/backend.

### Task 3: Recovery and operating handoff

**Files:** worker/service.js, worker/index.js, tests/recovery.test.js, commerce/README.md, commerce/catalog-overrides.example.json, .github/workflows/commerce-checks.yml.

**Interfaces:** scheduled reconcile checks pending Stripe sessions, retries paid submissions by external ID, polls Printful state/shipments, surfaces action-required states; authenticated operator endpoint lists redacted attention items.

- [ ] Write/run failing tests for accepted-but-timed-out Printful submissions, missing webhook recovery, split shipments, provider outages and unauthorized operator access.
- [ ] Implement retry leases, external ID reconciliation, monotonic payment state and operator attention monitoring; never confirm or refund automatically.
- [ ] Document exact account/configuration steps, secret names, catalog activation, staged payment tests, manual release and rollback.
- [ ] Run complete tests, syntax/types, local migration and Worker dry build, and responsive browser checks.
- [ ] Request a fresh whole-branch review, fix material findings with regression tests, commit all verified work. Report credential and launch gates accurately.
