# Dataset rights & quality checklist (first real seller)

Use for every real listing. AI scanners assist; they are **not** legal proof of ownership.

## Seller provides (required)

| # | Item | Evidence |
|---|---|---|
| 1 | Source name | Rights attestation `sourceName` |
| 2 | Ownership / authority | Written attestation + supporting doc (licence, contract, public-domain notice, or collection log) |
| 3 | Collection method + date | Attestation fields |
| 4 | Licence name (+ URL if any) | Attestation |
| 5 | Redistribution permitted for resale | Explicit yes/no + notes |
| 6 | Commercial use permitted | Explicit yes/no |
| 7 | Personal data included? | If yes: lawful basis / scrub plan — admin may block |
| 8 | Seller attestation accepted | Checkbox / API flag |
| 9 | Upload ownership evidence file(s) | Marketplace evidence upload (PDF/image/text) |

## N0RO pipeline checks (automatic)

| Check | Where |
|---|---|
| File type / size / signature | Import validation |
| Quality scan | Agent pipeline quality report |
| Provenance / rights scan | Rights scanner + legal status |
| Duplicate / entity resolution | Agent pipeline |
| Privacy heuristics (PII-ish columns) | Quality/rights findings |

## Admin gates (required before publish)

1. Seller profile `VERIFIED`
2. Rights attestation complete + evidence reviewed
3. Legal status `APPROVED` (admin review action)
4. Quality PASS, or WARN with documented owner accept
5. Product listing set (price, licence, delivery modes)
6. Admin approve / publish path only — no silent publish

## Withdrawal & entitlement

- Seller may **withdraw** listing anytime → entitlements revoked; downloads denied
- Admin **suspend/takedown** → same
- Buyers need `COMPLETED` purchase; `REFUNDED` / `REVOKED` deny access

## Do not

- Publish synthetic/pilot datasets as real inventory
- Treat scanner output as a licence
- Skip evidence for “obviously public” data without documented basis
