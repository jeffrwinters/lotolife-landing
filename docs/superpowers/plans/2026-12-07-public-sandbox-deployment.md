# Public sandbox deployment

User authorized deployment to test on December 7, 2026.

Design: keep GitHub Pages at lotolife.us and the existing isolated Cloudflare sandbox API. Publish an allowlisted static artifact, visibly label test payments, and keep search indexing disabled during testing. Change the sandbox API's single allowed storefront/return origin to https://lotolife.us. Credentials stay in staging; PayPal live remains blocked, and Printful remains draft-only. The staging hostname remains the API and webhook endpoint, with the public site now the checkout frontend.

Approach: an Actions artifact deployment preserves the domain and prevents publishing backend mappings or development files. A DNS/hosting migration or live payment activation is unnecessary for this test deployment.

- [ ] Add public sandbox artifact build and exclusion/domain/banner verification.
- [ ] Configure GitHub Pages artifact workflow; run tests and checks.
- [ ] Deploy API origin configuration, merge approved storefront changes, await Pages deployment.
- [ ] Verify public HTML/assets, origin enforcement, sandbox catalog and checkout creation/return URL without paying again. Record rollback and outcome.

Rollback: restore the prior Pages deployment, or revert the public deployment changes and run the workflow. Set CHECKOUT_ENABLED=false to stop new test checkouts; retain data/webhooks for existing orders. Restore staging SITE_ORIGIN only if moving checkout testing back to the staging frontend.
