# STEP 3 — PR #11 NORO Data merge gate

## 3.1 Baseline (before merge)

| Ref | SHA | Note |
|---|---|---|
| Canonical `origin/main` | `1d593a234b291b9cc2f7f3e2f968df2b12513e93` | “Fix proposal generation after preview approval.” |
| PR #13 `cursor/safe-autonomous-gates-149a` | `da287236386bb41635baad34543105daa43817f6` | Step 1 / 1.5 / 2. **Not** on `main` before this step |
| PR #11 `cursor/noro-data-operating-loop-149a` | `7ef5fe8a46f280c5eaca163f03840bc1cbb8d990` | Both PRs fork from `1d593a2` |

**Safest merge order executed:** merge PR #13 onto `main` first, then merge PR #11. Step 1–2 work was not discarded and was not treated as if it were already `main`.

## 3.2 Path audit (PR #11 vs `origin/main` `1d593a2`)

`53 files changed, 4408 insertions(+), 3 deletions(-)`

**Modified existing files (6):** `.env.example`, `README.md`, `package.json` (test glob only — no new npm dependencies), `prisma/schema.prisma` (append-only new models), `prisma/supabase-bootstrap.sql` (append-only new tables), `src/lib/marketing/pipeline-data.ts` (marketing nav `/data`; removes `#company` / footer Roadmap link).

**Added:** `reports/noro-data/**`, `src/lib/noro-data/**`, `src/components/noro-data/**`, `src/app/data/**`, `src/app/internal/data/page.tsx`, `src/app/api/noro-data/**`, `src/app/api/v1/noro-data/[category]/[action]/route.ts`.

**Deleted:** none.

**Schema:** new `NoroData*` models only. No change to `User` / `Project` / `Invoice` / `Proposal`. Runtime store is in-memory; bootstrap SQL is a persistence contract.

**Dependencies:** none added.

**Env:** comments only — `IPINFO_LITE_TOKEN`, `NORO_DATA_APP_KEY`. No existing env semantics changed.

**Routes:** `/data`, `/data/console`, `/data/docs`, `/data/docs/[endpoint]`, `/internal/data`, `/api/noro-data/console`, `/api/noro-data/operator`, `/api/v1/noro-data/[category]/[action]`.

**Server actions:** none from PR #11.

**Spine coupling:** no imports of `src/lib/auth`, `src/lib/payments`, checkout, `/start`, Product Contract, compiler, App Factory actions, or middleware. `app-factory.ts` only re-exports the NORO Data SDK.

## 3.3 Gate

**`ISOLATED_WITH_SAFE_ADDITIVE_SHARED_CHANGES`**

Shared-file overlap with PR #13 was `.env.example` and `package.json` test script. Merge kept **both** additive tails. Marketing nav is not the App Factory commercial/build spine.

PR #11 merged as-is (no endpoint, policy, or pricing edits).

## 3.4 NORO Data truth

Status remains **TECHNICAL_SANDBOX_PROVEN**.

Not `COMMERCE_READY` / `LIVE` / `PRODUCTION` / `REVENUE_PROVEN`.

Paying customers: **0 / 10 REAL EXTERNAL PAYING CUSTOMERS**.

`src/lib/noro-data/policy.ts` untouched. No Stripe.

## 3.5–3.7 Proof (merged tree)

NORO Data targeted (`noro-data.test.ts`): **15 pass / 0 fail** (gateway auth, credits, kill switch, SSRF, provider fallback, no fabrication).

Step 1/1.5/2 targeted (A-G4, A-G5, A-G7, Track D, checkout honesty, provenance): **all PASS**. `TEST_INTERNAL_MARK_PAID` is still not `VERIFIED_EXTERNAL_PAYMENT`.

A-G4: **AUDIT COMPLETE** and **SECURITY BAR PASS** still hold.

Full `npm test`: **141 pass / 19 fail**. The 19 are the same pre-existing `Missing DATABASE_URL` import failures. No new regressions.

V1 served capabilities remain PR #11’s five: `fx.latest`, `fx.convert`, `geo.lookup`, `web.extract`, `web.metadata`.

**As-is caveat (not changed):** `/internal/data` and `GET/POST /api/noro-data/operator` have **no** `requireInternalOperator`. That is PR #11 behavior, not a Step 1/2 regression.

## 3.8 Resulting source of truth

Canonical `main`: `a26723a8f0eccc9ab0179e0fface8c6424429666` (docs commit on top of merge `fae2316`).

PR #10 was not inspected or merged.
