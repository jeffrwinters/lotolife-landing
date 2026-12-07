# PayPal Checkout Implementation Plan

> Use superpowers:executing-plans to implement task by task.

**Goal:** Connect the approved PayPal merchant to isolated LOTO Life staging and prove sandbox payment to Printful draft.
**Architecture:** Add a PayPal payment adapter to existing Worker service, retaining Printful and Stripe compatibility. Use hosted approval, server capture, verified webhooks and account-bound order records.
**Tech Stack:** Existing TypeScript Worker/D1, fetch, browser JavaScript, Node tests and Wrangler.
**Spec:** docs/superpowers/specs/2026-12-07-paypal-checkout-design.md

## Constraints and review focus

- No live checkout until tax implementation is ready; sandbox tax is explicitly $0.
- No credentials, addresses or provider payloads in logs/git/public assets.
- Manual Printful confirmation only; protect quote totals, address and intended merchant before capture and fulfillment.
- Capture retries and webhooks must produce one draft; old Stripe orders cannot be captured with PayPal.
- Hostname allowlists and server-verified API responses prevent arbitrary redirects, SSRF and client-forged success.

### Task 1: Payment adapter and bound order service

Files: worker/paypal.ts, worker/types.ts, worker/service.ts, tests/paypal.test.js, tests/checkout.test.js.
Interfaces: createPayPalPayments returns createCheckout(Order), session(id, Order), verifyWebhook(raw, Headers). Service config records provider/account/mode; complete(id, capability) verifies capability before payment retrieval.

- [x] Write provider and service regression tests for fixed payload/idempotency, completed capture validation, wrong totals/payee/address, pending/refund, account isolation and return capability. Run RED.
- [x] Implement fixed-origin bounded PayPal API, OAuth, capture with stable request IDs, webhook postback and order validation. Preserve existing Stripe behavior. Run GREEN and commit.

### Task 2: HTTP and storefront

Files: worker/index.ts, commerce.js, wrangler.staging.jsonc, .dev.vars.example, tests/http.test.js, tests/commerce.test.js.
Interfaces: catalog includes paymentProvider; POST /api/paypal/complete accepts local orderId and capability; signed POST /api/webhooks/paypal handles approved/completed events. Frontend redirects only to configured provider host and completes returned local order with saved capability.

- [x] Write RED tests for missing config, sandbox/live gates, unauthorized completion, invalid webhook, provider redirect rejection and returned order completion.
- [x] Implement routes, configuration and explicit seller copy. Run full suite/type checks/build. Commit.

### Task 3: Configure and verify staging

Files: commerce/README.md, commerce/launch-products.json, operational records.

- [ ] Inspect PayPal developer sandbox, prepare dedicated app/webhook scope, obtain required action-time approval and install sandbox secrets through Cloudflare UI.
- [ ] Request independent whole-change review, fix material findings with regression tests, deploy test-only staging, run sandbox browser approval/capture, inspect Printful draft, replay event and verify one draft.
- [ ] Record evidence and live tax/policy gates, update draft PR and report accurate readiness. No live payment or production launch.
