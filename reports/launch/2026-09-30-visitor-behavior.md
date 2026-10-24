# NORO visitor behavior tracking — 2026-09-30

## Read-only production findings

Window: [2026-09-30T10:49:24.906Z, 2026-09-30T15:49:24.906Z).
Production launch telemetry recorded five homepage views: two referrers t.co, one www.linkedin.com, two without referrers. Zero launch events or feedback in this window. Read-only PostgreSQL queries also returned zero usage records, billing contracts created, or billing receipts in this window. Existing visit IDs identify events, not people or sessions. A full historical journey cannot be reconstructed.

Existing instrumentation covers paths/timestamps/referrers/product opens, successful email sign-ins, workspace first actions, Verify checkout-click events, and feedback. Account usage and billing records are separate. Existing telemetry does not link anonymous journeys, capture UTM fields, cover general CTA/pricing views or auth attempts, or prove exit pages.

## Forward tracking

All 16 requested event names are supported. Browser page/navigation/trial/pricing events are first-party. Product usage, authentication attempts, checkout creation/verified completion and feedback submission are observed at the existing server handlers. No provider, billing, entitlement, quota, price or auth flow changes were made.

Storage: /data/behavior/YYYY-MM-DD.jsonl on the existing mounted volume. Append-only writes are serialized within the application process. Each record holds server timestamp, anonymous visitor/session UUIDs (nullable for API/webhook events without browser identity), trusted account ID if available, event, path without query/hash, validated product/UTM tags and allowlisted metadata. Referrers store only hostname. Passwords, tokens, form text, emails, message bodies, IP addresses and user-agent strings are excluded. Existing feedback storage is preserved; feedback text is never copied into the new event log.

Anonymous visitor cookie: 30 days. Session and source cookies: 30 minutes of inactivity. HttpOnly, Secure in production, SameSite=Lax; cookie domain shared by n0ro.com and www.n0ro.com. No fingerprinting. Identifiable operator/proof/test traffic uses existing exclusion rules. Client events require JavaScript and are not guaranteed delivery if the browser closes immediately.

## Internal read-only report

GET /api/noro-data/behavior/report
Header: x-noro-operator-key (existing NORO_INTERNAL_OPERATOR_KEY).
Unauthorized requests return 403. Responses are no-store. Exact UTC interval is [now minus five hours, now). Report returns all requested counters, top pages and session journeys.

VISITORS is distinct anonymous cookie IDs, not a claim about individual people. LANDING_PAGE is the first observed page in the report window and is explicitly labeled. SOURCE uses recorded UTM/referrer attribution, otherwise null. LAST_EVENT is a recorded event, not an inferred browser exit. Runs count successful server responses. ACTIVATIONS is the first successful product action per session. CHECKOUT_COMPLETES is the first Stripe-verified checkout completion observed per account/product; later confirmations are deduplicated. These definitions appear in the report.

## Focused verification

- Production healthy; eight public routes returned 200 before deployment.
- Both launch-worktree typecheck and final production build passed.
- 26 focused tests passed: event privacy, exact report boundaries, UTC midnight, concurrent appends, lifetime checkout deduplication, and existing billing/trial safety.
- Isolated local HTTP tests passed: stable cookies, attribution continuity, report authorization/cache headers, rejected forged server events/foreign origins, operator/proof exclusions, sign-in/Google attempt counters, unauthorized checkout, invalid webhook signature, eight public routes.
- No synthetic production event, customer, subscription, charge or payment was created.

Deployment source is the current production main baseline plus only these tracking patches; unrelated launch-worktree work and the production UI are preserved.
