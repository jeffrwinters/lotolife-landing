# LOTO Life commerce setup

The implementation offers both LOTO Life and Midwest Boat Party in the current storefront. It is closed to payment by default. Printful API store 19194950, LOTO Life + MWBP Web Store, was created and associated with https://lotolife.us. The original BigCommerce store and its artwork remain unchanged. A separate staging Worker and D1 database are deployed with checkout disabled. No API credentials or live payments have been created, and the production storefront is unchanged.

## Local verification

Use Node 24.6 or newer. Run `npm ci`, `npm run types`, `npm test`, `npm run check` and `npm run build:api`. Type generation uses Wrangler's current generated runtime definitions. Tests use real SQLite for order persistence and provider fixtures at the network boundary. They do not establish live Stripe/Printful account readiness.

Apply the local schema with `npx wrangler d1 migrations apply lotolife-commerce --local`. Run `node tools/preview.mjs` for the storefront at http://127.0.0.1:4179. Run `npx wrangler dev --local --port 8787 --var SITE_ORIGIN:http://127.0.0.1:4179` for the API. For an integrated local checkout, set the `commerce-api` meta tag in index.html to `http://127.0.0.1:8787`, configure approved test products and local secrets, and enable checkout only in the local override. Do not commit local credentials or a localhost API origin.

## Staging deployment

The reviewed backend is deployed at https://lotolife-commerce-staging.jeff-r-winters.workers.dev. Configuration is wrangler.staging.jsonc; database migrations are applied to its isolated D1 database. The /api/catalog response currently returns ten previews, enabled=false and zero sellable products. Unauthenticated operator access returns 401 and checkout returns 503. No secrets are installed.

Use --config wrangler.staging.jsonc on staging Wrangler commands, including secret put and deploy. The root wrangler.jsonc retains a placeholder production database ID and is not the staging deployment target. The frontend commerce-api meta tag is still empty until an integrated staging checkout can be tested with approved catalog mappings and Stripe test credentials.

## Connect the services

1. Preserve Printful store 6558140 and its legacy artwork. Its BigCommerce sync is broken; reconnecting it does not connect this site. Use the new manual/API store 19194950. Recreate selected variants there using verified saved artwork/templates. Production Printful has no isolated fake fulfillment environment: use draft orders only until ready to pay for a sample.
2. Create a store-scoped Printful token for the new store. Needed scopes are `sync_products/read` and `orders`; no account-wide token is needed by the runtime. Creating a new persistent token requires action-time approval in the browser. Store it as the Worker secret `PRINTFUL_TOKEN`; never paste it into chat or commit it. Set `PRINTFUL_STORE_ID` to the new store ID.
3. Use a Stripe account belonging to LOTO Life. Configure business details, statement descriptor, customer support, receipt emails, tax registrations, product tax codes and shipping tax treatment. This code enables Stripe automatic tax with the fixed shipping address saved on the Checkout customer. Obtain test credentials first; set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as Worker secrets. Use `PAYMENT_MODE=test`. The implementation uses the pinned Stripe SDK's API version and limits checkout to supported card methods.
4. Create D1 `lotolife-commerce`; replace the all-zero local placeholder database ID in wrangler.jsonc with its returned ID. Apply migrations with `--remote` only for the intended staging/production database. Keep staging and production resources, tokens and webhook endpoints separate; use a separate config file for staging rather than sharing a database.
5. Generate a high-entropy operator secret for `ADMIN_TOKEN`. Store it with Wrangler's secret prompt. Each secret can be set with `npx wrangler secret put SECRET_NAME`; do not put values on command lines. A `.dev.vars` file is ignored and supported for local testing; `.dev.vars.example` contains placeholders only.
6. Deploy the backend to a verified HTTPS endpoint, register `/api/webhooks/stripe` in Stripe for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and `checkout.session.expired`, and install its signing secret. Set `SITE_ORIGIN` to the exact storefront origin. Set the frontend `commerce-api` meta tag to the verified HTTPS API origin. Verify the five-minute reconciliation schedule and authenticated operator checks before opening sales.

## Activate products and pricing

The six existing LOTO Life IDs are preserved. Four MWBP product families have been added as previews. The recovered community mark in assets/mwbp-mark.svg is an illustrative brand asset, not proof that the original Printful placement has been transferred. Apparel mockups are illustrations. The MWBP tank and hoodie silhouettes are approximate and must be replaced or reviewed before use as sales imagery.

Copy a row from catalog-overrides.example.json into catalog-overrides.json. Replace `syncVariantId` with the new store's actual synced variant ID, not a catalog variant ID or legacy product ID. Also pin `catalogVariantId` to its underlying Printful garment variant and `printFiles` to every approved non-preview print file’s type, ID and hash. The runtime compares garment, artwork and placements against this snapshot; replacing a design under the same sync ID blocks checkout. Set priceCents to a reviewed retail price in whole US cents. Use distinct stable variant IDs such as navy-m. Approve the product, artwork and individual variants only after checking the actual files, garment, fit, availability, mockup accuracy and print placements. Size information, descriptions and real mockups belong in shared/catalog.js and assets before activation. The runtime also checks Printful's synced/ignored status, active availability and usable print files before quoting and checking out.

Pricing must cover Printful product cost, shipping, payment fees, taxes that the merchant bears, returns allowance and desired contribution. Legacy Printful “Revenue” is not profit. Historical “Free shipping” product names and the ignored discount card are not imported as sellable offerings. AO Coolers, Soft Lines and personalized party packages remain separate previews.

Quote prices, recipient, garment, print files and shipping method are immutable server snapshots. Shipping service and rate are refreshed immediately before creating a new Stripe session; a changed rate requires a new customer-confirmed quote. Paid orders keep their original retail price when current listings are repriced or retired. Set fulfillmentBlocked=true on a product override to revoke its artwork for new fulfillment and hold affected paid orders for review. Quotes expire after 15 minutes; Stripe sessions expire 60 minutes from quote creation (45–60 minutes after creation of the Stripe session). Stripe owns tax calculation and shows the final total before payment. Changing the delivery address requires returning to the bag and getting a fresh quote. No delivery address is kept in browser storage. Browser-session storage holds bag selections and random order-status capabilities only.

## Prove the order flow before launch

Keep `CHECKOUT_ENABLED=false` until configuration and catalog review are complete. With test credentials and an approved test mapping, exercise a Stripe test card payment, canceled checkout, expired quote, unavailable variant, invalid webhook signature, repeated event and unavailable Printful. A successful test payment can create a real Printful draft; do not confirm it unless intentionally buying a sample.

Verify that only one draft exists for the stable external order ID after replaying events or losing a response. Check delivery address, sizes, colors, print placement, tax, shipping rate and total in the providers' dashboards. Test at desktop, 390px and 320px, including physical iPhone/Safari before launch. Review shipping/returns/privacy terms and make support contact details visible. Set live credentials, live webhook secret and `PAYMENT_MODE=live` only when approved for real payments. Set `CHECKOUT_ENABLED=true` as the final launch switch.

The operator must manually confirm Printful drafts in the Printful dashboard. This is the chargeable step that starts fulfillment; the application never calls the confirmation endpoint. Approving this code does not approve a particular sample order or automatic future fulfillment.

## Operate and recover

Poll `GET /api/admin/attention` using `Authorization: Bearer <ADMIN_TOKEN>` from an authorized operator system. The response contains IDs and states, not recipient addresses. `draft` means manual review is required, `paid` plus `fulfillment_retry` means the scheduled job will reconcile/retry, and `review` requires investigation. Configure an external uptime/attention monitor to notify the operator; the Worker logs a redacted attention count every five minutes. This repository does not configure a mail provider or send operator emails.

Reconciliation checks pending Stripe sessions to recover missed notifications, looks up unknown Printful submissions by external ID before retrying, and polls draft/submitted/held/partially shipped orders for fulfillment and split-shipment tracking. Provider holds and unfamiliar statuses are surfaced for operator attention. Failed polls record an attempt and a five-minute backoff so another order can progress. Orders in `review` are not automatically retried. Compare Stripe and Printful dashboards using the stored order ID before manual recovery. Before refunding or canceling, call POST /api/admin/orders/ORDER_ID/hold with the operator Authorization header and require a successful response. It stops new fulfillment retries under the order lease; it does not cancel Printful or refund Stripe. Then cancel any unfulfilled Printful order and issue the appropriate Stripe refund through the dashboards, and reconcile the support record. The backend also rechecks Stripe’s current charge refund state before retrying a paid order. Refunds and cancellations are deliberately manual.

The private status endpoint requires an unguessable browser-session capability in the Authorization header. It returns state and shipment tracking only; order IDs alone never grant access. On a new browser or after session storage is cleared, support must handle lookup. Confirm Stripe receipts are enabled so customers have a payment record independent of that session. Automated shipment email notifications are not configured; tracking is available in the original browser session and via operator support.

Keep a documented retention period for customer shipping data and backups before launch, and remove expired/unneeded order data through an authorized maintenance process. Rate-limit hashes expire from the local table after 24 hours. Provider payloads, addresses, tokens and Stripe event bodies must not be logged.

## Rollback

Set `CHECKOUT_ENABLED=false` to stop new quotes and sessions. Keep webhooks and scheduled reconciliation running so already-paid orders continue to be tracked. Existing Stripe sessions can still complete; disabling the switch is not a cancellation or refund. Expire outstanding sessions in Stripe if needed. Restore the previous frontend deployment while retaining D1 data and the new Printful store; do not remove the legacy store or delete paid-order records as a rollback.

## Sources

[Printful API](https://developers.printful.com/docs/), [manual/API stores](https://help.printful.com/hc/en-us/articles/50262225690257-How-do-I-create-and-use-a-manual-order-API-store), [Stripe fulfillment](https://docs.stripe.com/checkout/fulfillment), [Cloudflare Worker best practices](https://developers.cloudflare.com/workers/best-practices/).
