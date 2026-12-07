# Public sandbox deployment

User authorized deployment to test on December 7, 2026.

Design: keep GitHub Pages at lotolife.us and the existing isolated Cloudflare sandbox API. Publish an allowlisted static artifact, visibly label test payments, and keep search indexing disabled during testing. Change the sandbox API's single allowed storefront/return origin to https://lotolife.us. Credentials stay in staging; PayPal live remains blocked, and Printful remains draft-only. The staging hostname remains the API and webhook endpoint, with the public site now the checkout frontend.

Approach: an Actions artifact deployment preserves the domain and prevents publishing backend mappings or development files. A DNS/hosting migration or live payment activation is unnecessary for this test deployment.

- [x] Add public sandbox artifact build and exclusion/domain/banner verification.
- [x] Configure GitHub Pages artifact workflow; run tests and checks.
- [x] Deploy API origin configuration, merge approved storefront changes, await Pages deployment.
- [x] Verify public HTML/assets, origin enforcement, sandbox catalog and checkout creation/return URL without paying again. Record rollback and outcome.

Rollback: restore the prior Pages deployment, or revert the public deployment changes and run the workflow. Set CHECKOUT_ENABLED=false to stop new test checkouts; retain data/webhooks for existing orders. Restore staging SITE_ORIGIN only if moving checkout testing back to the staging frontend.

Verified outcome: Pages run 47881119153 deployed commit 0cb92ca successfully; Commerce checks also passed. Worker version a2bfbcbe-cb50-4b99-b9d0-5bbb34add03a uses the public HTTPS origin and sandbox only. Chrome public-site test loaded approved options, added Black/S tee, quoted $28 + $4.95 shipping, redirected to sandbox PayPal order 13J0187258336020W, and canceled back to lotolife.us with the bag intact. No new payment or fulfillment charge. Cleared the fixture bag and left the public site open. Browser error log was empty. Backend source, mapping file and local recovery file URLs returned 404; actual product imagery returned 200. Public-origin catalog returned enabled PayPal/test with two sellable products; unapproved origin returned 403. HTTPS browsing works; GitHub did not yet permit its optional HTTPS enforcement setting because certificate issuance is pending. No certificate validation was bypassed.
