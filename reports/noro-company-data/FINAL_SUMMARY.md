# Final summary — National company-data acquisition (local)

## Actually downloaded / imported (this phase)

| Action | Result |
|---|---|
| Inspected local DB | 8.13M → **8.16M** rows; **9.65 GB**; contacts still **0** |
| CO open data | **5,000** rows imported (APPROVED) |
| CT open data | **2,000** rows imported (APPROVED) |
| UK CH Basic part1 | **25,000** rows imported (APPROVED); CSV already on disk |
| PA open data | Adapter dry-run OK — not bulk-loaded |
| Full UK / full CO / GLEIF / paid SOS | **Not** downloaded/imported |
| Fly.io / production | **Unchanged** (no upload, no resize) |

## Deliverables

1. `SOURCE_CATALOG.md` — state-by-state + UK + federal licences  
2. `US_UK_COVERAGE_MATRIX.md` — discovery vs import status  
3. `DATA_QUALITY_REPORT.md` — measured counts  
4. `STORAGE_CAPACITY_PLAN.md` — measured sizes + Fly.io list pricing  
5. `INGESTION_PLAN.md` — phased plan  
6. Working importers: `scripts/registry/*` (+ new `import-open-data.mjs`)  
7. `IMPORT_REPORT.md` — measured upserts / rejects / licence limits  
8. Gaps/blockers — most US states PAID_ONLY or no free bulk; FL REVIEW_REQUIRED; storage approval before full UK

## Licences needing review before commercial API claims

- Florida Sunbiz informational ToU (`us_fl`)
- Any CT/DC email fields under privacy / PECR-adjacent policies
- SAM.gov (not ingested)

## Storage

Measured ~9.65 GB now. Full free APPROVED path estimated ~28–32 GB normalized; recommend **80 GB** private capacity before full loads. Fly Volumes ~$0.15/GB-mo (list). **No discount assumed. Nothing provisioned.**

## API / product

PR #65 Company Data API remains the integration surface. Contacts stay empty until eligible `NoroRegistryContact` rows exist. No “contact-data replacement” marketing. No live Stripe.
