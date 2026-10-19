# Unresolved decisions (require your approval)

1. **Hosting:** Where should the 8.1M registry live for production (private Postgres vs never leave Mac)? Mac Postgres is not reachable from Vercel.
2. **Data rights:** Confirm commercial API redistribution for `us-ny-open-ny`, `us-fl-sunbiz-informational`, and `us-sec-edgar-public` (FL labelled informational).
3. **UK / other jurisdictions:** Not present in current DB — load Companies House (or others) only after licence review.
4. **Contact data product:** Current registry has **0** contacts. Contact claims need a separate licensed corpus (not the free enrichment pilot dump) before marketing against $250–$1,500 “contact data spend”.
5. **Stripe:** Dedicated $250 / $500 / $1,500 / Enterprise prices — create only with explicit authorization; do not enable live checkout yet.
6. **Entitlement mapping:** Keep metering on existing `api` product vs new launch product id.
7. **Bulk / enterprise contracts:** Custom rate limits, audit logging, DPA — legal + security review.
8. **Security:** Network isolation, least-privilege DB role (SELECT-only), secret management for `NORO_REGISTRY_DATABASE_URL`.
9. **Verify UX:** Whether registry candidates appear in the public `/verify` UI or remain API-only.
10. **Prospects CSV (10k Wikidata-enriched):** Whether any subset may be offered via API after rights review (currently excluded).
