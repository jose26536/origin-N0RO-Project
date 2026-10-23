# First real seller — onboarding invitation & process

**Status:** Process ready. No real seller or real dataset has been fabricated.  
**Production:** Fly `n0ro` marketplace uploads are open (`NORO_MARKETPLACE_SELLER_UPLOADS_OPEN=1`); admin VERIFIED still required before sell ops.

## What I need from you to onboard seller #1

Provide **one** of the following (do not invent contacts):

1. **Introduction email** (or LinkedIn/Warm intro) to a real data owner who has redistribution rights, **or**
2. **Seller contact details** you authorize us to invite:
   - Full name / organization
   - Work email
   - Country of business
   - Brief description of the dataset and rights basis
3. Optional: preferred price range (USD) and delivery mode (CSV download / API).

Until that introduction exists, status remains: **registered ✗ / rights checked ✗ / dataset uploaded ✗ / approved ✗ / published ✗**.

## Invitation email (copy/paste)

**Subject:** Invitation to sell verified datasets on N0RO Marketplace

```
Hello {Name},

N0RO is inviting you to list a dataset on our marketplace at https://www.n0ro.com/data/marketplace

What you’ll do:
1) Sign in with Google at https://www.n0ro.com/auth/google?next=%2Fdata%2Fmarketplace
2) Create a Seller profile (organization, country, business contact)
3) Wait for N0RO admin verification (required before upload)
4) Create a dataset draft → upload CSV/JSON/Excel or connect an API source
5) Complete the rights attestation + upload ownership/redistribution evidence
6) Accept quality report (or request reprocess)
7) Set product listing (price, licence, delivery modes)
8) Submit for admin legal review → publish only after approval

Important:
- You must have clear ownership or redistribution rights. AI scanners assist review; they are not legal proof.
- Buyers only access datasets after a completed purchase entitlement.
- You may withdraw a listing at any time; entitlements are then revoked.
- Payouts are not yet enabled. Sales appear on your seller ledger for reconciliation only until Stripe Connect payouts are approved.

Reply to this email with any questions, or reply “ready” and we’ll verify your seller profile after you sign in.

— N0RO Marketplace
```

## Operator checklist (after seller accepts)

| Step | Action | Gate |
|---|---|---|
| 1 | Seller Google sign-in → marketplace profile (`role=seller`) | Session cookie + profile row |
| 2 | Admin `POST /api/noro-data/marketplace/admin/sellers/{accountId}` → `VERIFIED` with reason | Or allowlist account id |
| 3 | Seller creates draft + imports file/API | Uploads open or allowlisted |
| 4 | Rights attestation + evidence upload | Legal status progresses |
| 5 | Quality accept | Quality gate |
| 6 | Product listing (price ≥ $0.50 for Stripe test) | Product row |
| 7 | Admin review `approve` then publish path | Catalog only shows PUBLISHED |
| 8 | Buyer purchase (ledger today; stripe_test after secrets) | Entitlement before download |
| 9 | Seller may `withdraw` | Entitlements revoked |

## Rights & privacy requirements (seller-facing)

Full checklist: **`DATASET_RIGHTS_CHECKLIST.md`**.

Sellers must attest and evidence:

- Source name and ownership/authority
- Collection method and date
- Licence / redistribution / commercial use permissions
- Whether personal data is included (and lawful basis if so)
- Explicit seller attestation acceptance
- Upload at least one ownership/redistribution evidence file

Admin must approve legal status before publication. Duplicate / quality / provenance checks run in the 6-agent pipeline.

## Exact information required from you (operator)

Reply with **one** block (fill blanks — do not invent):

```
Seller full name:
Organization:
Work email:
Country:
Dataset one-liner:
Rights basis (owner / licence / public domain / other):
May I email the invitation above? (yes/no)
Preferred price USD (optional):
Delivery: csv / api / both (optional):
```

Until that block exists: **registered ✗ / rights checked ✗ / dataset uploaded ✗ / approved ✗ / published ✗**.

## Entitlement rule

Download and Data API require a **COMPLETED** purchase for that buyer + dataset. Suspend/withdraw/takedown/refund revoke access.
