# Source-by-source ingestion implementation plan

## Pipeline architecture (implemented / extended)

```
raw/ (local only)  →  adapters  →  normalize  →  upsert NoroRegistryCompany
                                              ↘ optional NoroRegistryContact
checkpoints JSON + sha256 manifests
```

| Component | Path | Status |
|---|---|---|
| UK CH Basic importer | `scripts/registry/import-uk-ch-basic.mjs` | Working (sample 25k) |
| US SEC tickers | `scripts/registry/import-us-sec-tickers.mjs` | Existing |
| US NY/FL | `scripts/registry/import-us-state.mjs` | Existing (full corpus already loaded) |
| Open-data Socrata/ArcGIS | `scripts/registry/import-open-data.mjs` | Working (CO 5k, CT 2k; PA dry-run) |
| Migrations | `prisma/migrations/20261016*` / `20261017*` / `20261019180000_noro_registry_contact` | Local contact table applied |
| API | PR #65 `/api/v1/company-data` | Unchanged contracts; contacts stay empty until eligible rows exist |

## Phased execution

### Phase A — Documentation & matrix ✅
Catalogue + coverage matrix + storage plan + quality report.

### Phase B — Sample APPROVED loads ✅
CO, CT, UK part1 sample into scratch DB.

### Phase C — Full free loads (local, after disk headroom)
1. UK parts 2–7 (resume/checkpoint)
2. Full CO / CT / PA / OR / IA / DC
3. GLEIF Golden Copy (CC0)
4. Re-measure DB size + field coverage

### Phase D — Licence blockers
- FL commercial API exposure review
- Any CT/DC email redistribution under privacy laws
- SAM.gov explicitly out until review

### Phase E — Paid SOS (approval required)
WI $40 → CA $100 → NV $125 → larger TX/MA/etc.

### Phase F — Hosting (approval required)
Private Postgres / Fly volume plan per `STORAGE_CAPACITY_PLAN.md`. No production cutover in this phase.

## Contact product rules

| Status | Meaning |
|---|---|
| `DISCOVERED` | Seen on a permitted page/dataset, not confirmed |
| `SOURCE_CONFIRMED` | Present in official open dataset field |
| `SYNTAX_VALID` | Passes syntax check only |
| `MAILBOX_VERIFIED` | Real mailbox probe succeeded (none implemented here) |
| `UNVERIFIED` | Default / unknown |

Never set `MAILBOX_VERIFIED` from syntax or website listing.
