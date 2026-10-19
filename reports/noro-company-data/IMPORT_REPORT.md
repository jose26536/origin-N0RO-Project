# Measured import report (local scratch only)

**Database:** `noro_registry_test` @ 127.0.0.1  
**Production / Fly.io:** unchanged  
**Credentials:** not recorded

## Totals after this session

| Metric | Value |
|---|---:|
| Total companies | **8,159,107** |
| By source | NY 4,300,379 · FL 3,818,699 · UK CH 25,000 · SEC 8,029 · CO 5,000 · CT 2,000 |
| `NoroRegistryContact` rows | **0** |
| Entity rows with email/phone/website fields | **0** (contacts product empty) |
| DB size | **9,649 MB** |

## This session’s imports

| Source | Licence | Requested | Upserted | Rejected | Contacts written | Checksum / notes |
|---|---|---:|---:|---:|---:|---|
| CO `4ykn-tg5h` | APPROVED public domain | 5,000 | **5,000** | 0 | 0 | API pagination; metrics in `/tmp/noro-registry-checkpoints/open-data-co-metrics.json` |
| CT `n7gp-d28j` | APPROVED public domain | 2,000 | **2,000** | 0 | 0 | No emails in first 2k page |
| UK CH Basic part1 CSV | APPROVED public register | 25,000 | **25,000** | 0 | 0 | sha256 `01ea8b90…ae0493`; 3,303 previous-name rows; 5991 rows/s |
| PA open data | APPROVED | dry-run 3 | 0 | 0 | 0 | Adapter validated; full sample not loaded |
| OR / DC / IA / GLEIF | APPROVED | — | 0 | — | — | Planned only |

## Duplicates / identity

- Upserts key on `(jurisdiction, companyNumber)` — idempotent.
- No cross-jurisdiction merges by name.
- UK previous names stored in `NoroRegistryPreviousName` (3,303 for the 25k sample).

## Field coverage (new samples)

| Field | CO 5k | CT 2k | UK 25k |
|---|---|---|---|
| legalName | 100% | 100% | 100% |
| companyNumber | 100% | 100% | 100% |
| status | yes | yes | yes |
| address JSON | yes | yes | yes |
| website | no | no | no |
| email | no | no in sample | no |
| phone | no | no | no |
| officers as contacts | no (agent in facts only) | no | no |

## Licence limitations

- FL corpus remains `REVIEW_REQUIRED` — already present; commercial API exposure needs counsel.
- UK Free Product is not OGL; CH imposes no reuse rules on public-register data but third-party copyright / UK GDPR / PECR still apply — no personal contact harvesting from Free Product (none present).
- CT/DC may expose emails on some rows — written only to `NoroRegistryContact` with `SOURCE_CONFIRMED`, never `MAILBOX_VERIFIED`.

## Not done

- Full UK 7-part load
- Full CO/CT/PA/OR/DC/IA
- GLEIF Golden Copy
- Any paid SOS purchase
- Fly.io upload
