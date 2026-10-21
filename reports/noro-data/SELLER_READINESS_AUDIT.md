# N0RO Marketplace — Seller Readiness Audit (updated after completion loop)

**Date:** 2026-10-21 (UTC)
**Branch:** `cursor/registry-recovery-pipeline-1859` · PR #73
**Scope:** Seller → review → publish → buy (test/ledger) → download.
**Constraint:** No production deploy, no live charges, no production uploads from this agent.

---

## Recommendation

**B. CONTROLLED PRIVATE PILOT — invite-only sellers with explicit authorization and verified safeguards.**

Code + local automated gates now implement deny-by-default seller approval, ownership isolation tests (two accounts), withdraw/delete with entitlement revocation, quotas/rate limits, and safe purchase modes (`disabled` default / `ledger` / `stripe_test`). Production uploads remain **closed** until `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=1` or allowlist + admin VERIFIED. Live Stripe marketplace charging remains unavailable by design.

Not **C**: production dual-session IDOR and restart durability drills were not re-run against Fly (no prod mutation). Payouts are not integrated.

---

## Acceptance criteria (local)

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Seller invite / admin approval | **PASS** | `policy.ts` `sellerMayOperate`; admin `POST …/admin/sellers/{id}`; allowlist; UI verify controls |
| 2 | Onboarding + rights declarations | **PASS** | Profile + draft onboarding + `submitRightsAttestation` |
| 3 | Secure upload limits / ownership | **PASS** | 25 MiB, formats, signatures; owner checks before import |
| 4 | Private quarantine storage | **PASS** | `/marketplace/{account}/{dataset}/` mode 0700/0600; not auto-public |
| 5 | Validation / malformed rejection | **PASS** | file-validation + persistence corrupt-xlsx mapping |
| 6 | Processing + status | **PASS** | 6-agent pipeline + statusReason |
| 7 | Quality checks | **PASS** | quality-scanner + WARN/FAIL gates |
| 8 | Redacted preview | **PASS** | `samplesRedacted` in quality report / public views |
| 9 | Seller dashboard | **PASS** | inventory, approval banner, withdraw/delete, steps |
| 10 | Admin workflow | **PASS** | queue + seller verify + publish/takedown |
| 11 | Publication after review only | **PASS** | seller cannot publish; dual gates |
| 12 | Pricing updates + re-review | **PASS** | material change → `REVIEW_REQUIRED` + revoke |
| 13 | Reject / takedown / withdraw / delete | **PASS** | service + HTTP lifecycle + audits |
| 14 | Catalog fields | **PASS** | publicListingView (published only) |
| 15 | Purchase / entitlement / download | **PASS** (ledger + stripe_test fulfill) | purchases default off; tests enable ledger/stripe_test |
| 16 | Sales reporting | **PASS** (no payouts claimed) | `sellerSalesReport` → `payoutStatus: not_integrated` |
| 17 | UX states | **PASS** | loading/empty/error/approval messages |
| 18 | Ops documentation | **PASS** | `docs/noro-data/MARKETPLACE_OPS.md` |

### Security gates (local)

| Gate | Result |
|---|---|
| Deny-by-default seller approval | **PASS** |
| Two-account IDOR (read/import/delete) | **PASS** (`marketplace.test.ts`) |
| Admin-only moderation | **PASS** |
| Takedown revokes downloads | **PASS** |
| No self-publish | **PASS** |
| Price tamper blocked on fulfill | **PASS** |
| Webhook/event idempotency (process-local) | **PASS** |
| Purchase live mode rejected | **PASS** (`commerce.ts`) |

### Local test run

```text
node --import tsx --test \
  src/lib/noro-data/marketplace/marketplace.test.ts \
  src/lib/noro-data/marketplace/readiness.test.ts
# pass 22 / fail 0
```

Persistence suite still requires `NORO_MARKETPLACE_TEST_DATABASE_URL` (skipped when unset).

---

## Production posture (unchanged ops constraints)

| Item | Status |
|---|---|
| Fly `n0ro` volume `/data` | Previously verified; **not mutated** this loop |
| Seller uploads open | **Closed** (`SELLER_UPLOADS_OPEN` default 0) |
| Purchases | **Disabled** default |
| Dual-session prod IDOR | **NOT VERIFIED** this loop (by design — no prod accounts) |
| Restart durability drill | **NOT VERIFIED** this loop |

---

## Residual external prerequisites

1. Ops: set allowlist and/or verify invitees; optionally open `NORO_MARKETPLACE_SELLER_UPLOADS_OPEN` for pilot.
2. Apply additive `externalRef` column if not already present (`ALTER … ADD COLUMN IF NOT EXISTS` in marketplace migration).
3. Stripe test keys + signed webhook wiring if moving beyond ledger/test-complete (fulfill adapter exists; live capture still rejected).
4. Explicit authorization before production deploy / purchase enable / payouts.

---

## Release rule

Do **not** invite arbitrary external sellers until allowlist/verify process is used. Do **not** enable live marketplace card charging without a separate authorization. Production was not changed by this completion loop.
