# PayPal checkout for LOTO Life

The owner authorized the existing Midwestboatparty LLC PayPal account for LOTO Life, replacing the disconnected Anchorrides Stripe connection. Preserve approved products/prices, fixed delivery quotes, capabilities, order recovery and manual-only Printful release. The owner asked to proceed; implementation choices are delegated.

## Approach

Use PayPal Orders v2 hosted approval, fixed provided shipping address and PAY_NOW. This fits the existing redirect checkout without enrolling in Expanded Checkout. Embedded card fields require additional merchant onboarding and are outside this initial integration. No new Stripe account is needed.

The server creates orders and verifies/captures approved payments; redirects alone never prove payment. Bind each local order to payment provider, mode and merchant account. Retain legacy Stripe records without querying them through PayPal. Verify PayPal webhooks through the official postback API and re-fetch orders from fixed API origins. Capture uses stable request IDs and validates the server quote, payee, reference, address, currency, totals and completed capture. Recover by polling, never automatically confirm Printful.

Sandbox-only credentials, sandbox buyer and test tax $0 support staging tests. Live PayPal checkout stays blocked until an actual tax calculation integration/approved tax treatment exists; no guessed rates or claims of tax exemption. Branding states that LOTO Life merchandise is sold by Midwestboatparty LLC. No account-wide merchant details, legacy credentials, bank information or unrelated integrations change.

Create a dedicated sandbox REST app and webhook only with action-time access approval; store credentials only as encrypted staging secrets. Do not create live orders or send real money. Test payment, duplicate capture/event, canceled/unapproved orders, wrong merchant/amount/address, missing signatures, provider failures and recovery. Then run browser sandbox checkout to one real Printful draft and replay its webhook.
