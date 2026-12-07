# LOTO Life and Midwest Boat Party commerce design

Approved for implementation by Jeff on December 6, 2026. Offer both the new LOTO Life designs and existing Midwest Boat Party merchandise through lotolife.us, retaining the current storefront. The objective from the original project is a profitable relaunch with manageable operating costs.

## Decisions and current state

Jeff selected both collections. The technical approach below is the agent's recommendation; Jeff approved implementation of this design.

The existing site is static HTML, CSS and JavaScript on GitHub Pages. Six LOTO Life apparel and cap concepts are rendered as inline SVG illustrations in app.js. These are not production print files or verified garment variants. Existing category search, favorites, dealer previews and party package previews must continue working.

Printful store 6558140 retains 30 legacy products and reports a sync error of “Not found.” Its product editor links to the former BigCommerce store. Dashboard counts are 29 synced, 11 discontinued, 2 out of stock and 2 ignored; these groups overlap and do not establish orderability. The heavyweight tee retains a layer named MWBP-Logo---No-Prop.png. Other products require individual artwork verification; their names alone do not establish their brand.

All three product pages were reviewed. Legacy products include tees, tanks, polos, caps, beanie, hoodie, quarter zip, sports bra, leggings, shorts, bikini, mugs, water bottle, towel, bags, mouse pad and phone case. The ignored Midwest Boat Party Discount Card is not a Printful fulfillment product. Historical “Free shipping” names must not become new shipping promises.

## Approaches

Recommended: retain the current site, add a small commerce backend and hosted Stripe Checkout, and connect a separate Printful manual/API store. This preserves the site and avoids introducing another full storefront platform, but makes catalog validation, order recovery and monitoring our responsibility. Costs and account readiness must be checked before deployment; no zero-cost promise is made.

Alternative: attach a hosted commerce platform with its native Printful integration. This supplies more order-management features but adds platform costs and storefront adaptation. Reconnecting BigCommerce alone would restore the old integration target rather than connect the current static site.

## Customer experience and catalog

Collection selection: All / LOTO Life / Midwest Boat Party. Existing garment category filters and search combine with the collection selection. Every card and detail view identifies its collection. Stable product IDs preserve saved favorites.

Start with a small verified assortment from each collection; inventorying 30 records does not mean launching all 30. Each sellable item needs approved artwork, actual product photographs or labeled mockups, current Printful variant IDs, print placements, size information, shipping eligibility and an approved retail price. LOTO Life SVG concepts need production artwork and print or embroidery suitability review. Caps may require digitization and additional costs.

Products remain previews until verified. Discontinued, ignored, unmapped or unavailable variants cannot enter checkout. AO Coolers, Soft Lines and personalized party packages remain their existing previews in this phase; they use different sourcing and approval workflows.

## Payment and fulfillment

Proposed components: existing GitHub Pages frontend, Cloudflare Worker API with D1 order records, Stripe-hosted Checkout and a new Printful manual/API store. Confirm service access and current documentation before implementation. Keep credentials in backend secrets, never in static assets, browser storage, git or chat output.

The backend owns prices, SKU mappings, allowed quantities and supported destinations. Initially limit checkout to eligible US destinations with confirmed shipping rules. Revalidate variants and shipping before creating a checkout session; show shipping and any configured tax before payment. Tax settings, retail prices, returns policy and customer support details require business approval before launch.

Create a durable pending order and Stripe session with stable identifiers. A verified server-side payment event, not the browser success page, marks it paid. Duplicate and delayed events must not create duplicate Printful orders. Unpaid or canceled sessions never submit fulfillment.

Initial rollout creates paid Printful orders as drafts for manual review. Explicit approval is required before charging Printful and releasing the first live order. Subsequent automated confirmation is a separate operational decision. Store the external order reference, Printful ID, payment state, fulfillment state and shipment tracking. Handle split shipments. Confirm customer-facing order and shipment notifications during implementation without exposing private order data through guessable URLs.

If Printful fails after payment, retain a paid/action-required order and surface it to the operator for retry, cancellation or refund. Reconcile unknown submission outcomes by external ID before retrying. A persistent reconciliation job catches missed events and stalled orders. Redact customer information and credentials from logs; retain only information needed to fulfill and support orders.

## Validation and launch

Validate combined filters, search, dialog accessibility, favorites and mobile layout. Test tampered prices/SKUs, unavailable variants, checkout cancellation, failed/unpaid payments, signed and invalid webhooks, repeated events, Printful failures, unknown outcomes and order recovery. Use Stripe test mode and mocked Printful responses first; a real Printful draft requires approved service access, and fulfillment confirmation is chargeable.

Launch requires approved SKU/artwork mappings and retail margins including printing, shipping, payment fees and returns allowance; shipping/tax and policy settings; operational alerts and recovery; and a successful end-to-end test. Do not claim tested checkout from a frontend-only preview.

## Implementation boundaries and references

Preserve the old Printful store and artwork while building the replacement connection. The replacement manual/API store 19194950 was created and its website set to lotolife.us. No BigCommerce reconnection, deletion, credential creation, paid order, account subscription or production deployment has occurred in this task. Isolate implementation from the existing checkout-free production site; repository edits and integration tests follow design approval. Implementation may settle endpoint names, migrations, cache intervals and test tooling.

Sources: logged-in Printful dashboard inspected December 6, 2026; existing landing/README.md, app.js and DEPLOYMENT-STATUS.md; [Printful manual/API stores](https://help.printful.com/hc/en-us/articles/50262225690257-How-do-I-create-and-use-a-manual-order-API-store); [Printful API](https://developers.printful.com/docs/); [Stripe fulfillment](https://docs.stripe.com/checkout/fulfillment).
