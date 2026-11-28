# Shared company id

Status: approved for local implementation. This note does not change production, Fly, Stripe, or the database schema. The read path is on branch `milestone-1-company-record` and has not been committed or pushed.

Scope of the code that accompanies this note: a local read path only. Verify can load a company already saved in `NoroRegistryCompany` by LEI or by official company number. It does not save a new Verify result, point a lead at the id, call Companies House, or add a payment flow.

Pull request #88 was reviewed and is not merged. It already contains the Autonomous Director and MissionEngine. Leads M5 stops with `INSUFFICIENT_COMPANY_IDENTITY` when a canonical company id is missing. This branch does not copy that engine and does not rewire leads. The id defined here is the id those later steps can store.

## Id rule

One company has one shared id.

1. If the company has a valid LEI, the shared id is that LEI. Example: `5493001KJTIIGC8Y1R12`.
2. If it does not, the shared id is `{country}:{registry}:{official number}`. The official number is kept as issued, including leading zeros.
   - New York: `US:NY:123456`
   - SEC ticker file, no LEI: `US:SEC:0000320193`
   - Florida: `US:FL:P19000004539`
   - Companies House, not built in this step: `GB:CH:01234567`

When an LEI is later known, it replaces the fallback id. The registry row stays a source on that same company. It does not become a second company.

`NoroRegistryCompany.id` stays the importer key (`us_ny:{DOS ID}`, `us_fl:{document number}`, `us_sec:{CIK}`). Changing those stored keys would be a migration, and this step does not migrate anything. The shared id is derived when the row is read.

The table defaults `country = GB` and `sourceCode = uk_ch` stay as they are, because changing them is a migration. Import scripts for New York, Florida, and SEC already write `country` and `sourceCode` on each row. A later writer must set both itself. Companies House, when it is approved, writes `country = GB` and `sourceCode = uk_ch`.

## Field map

Each source keeps its own source URL, licence, and snapshot date. A missing field stays missing.

| Source | Shared id | Official number | Name field | Also kept | Not an id |
| --- | --- | --- | --- | --- | --- |
| GLEIF | The LEI | Registration number, stored on the record, not used as the id | Legal name | Jurisdiction, entity status, registration authority, source URL, retrieval time | A name match |
| SEC `company_tickers.json` | LEI if one is already known, otherwise `US:SEC:{CIK}` | `cik_str`, zero-padded to 10 digits by the existing importer | `title` | Tickers, EDGAR source URL, snapshot date | The ticker. A title match is not proof of the LEI |
| New York Open NY | LEI if stored on the row, otherwise `US:NY:{DOS ID}` | DOS ID | Current Entity Name | Entity type, filing date, address, source URL, licence, snapshot date | County or address |
| Florida Sunbiz | LEI if stored on the row, otherwise `US:FL:{document number}` | Document number | Corporation name from the quarterly file | Status, address, source URL, licence, snapshot date | A certificate of status. This file is a snapshot |
| Companies House | LEI if one is known, otherwise `GB:CH:{company number}` | `company_number` | Company name | Attribution required on every returned field | No client in this step. No bulk download and no resale |

GLEIF does not write a `NoroRegistryCompany` row in this step. A lookup by LEI still returns that LEI as the shared id when no saved row exists. A lookup by company number returns a row only when one was imported.

Current NY, FL, and SEC imports do not store an LEI. Their shared id is the fallback form until a later approved step records one in `facts.lei`.

## Read path

`loadSavedCompanyForVerify` reads the local registry database pointed at by `NORO_REGISTRY_DATABASE_URL`. That URL stays loopback-only unless the existing private-network flag is set. The function does not call GLEIF and does not insert a row.

- By LEI: the row matches `facts.lei`. The shared id is the LEI.
- By company number: the row matches `companyNumber`. Pass `country` and `registry` (`NY`, `FL`, `SEC`, or `CH`) when the same number could exist in more than one registry. The loader returns no id rather than guessing.
- The same fixture loaded twice returns the same shared id. The acceptance fixtures are a New York DOS id `1234567` (`US:NY:1234567`) and an SEC CIK `0000320193` (`US:SEC:0000320193`).

Verify calls this loader. A request that only has a company number returns the saved row and its shared id. A normal GLEIF check still runs when a name or LEI is present and no check has been saved yet.

## Saved check (1.3)

A GLEIF profile is stored with its source and retrieval time. The next search for that same LEI returns the stored profile, including that source and time, and does not call GLEIF again. A GLEIF miss for that LEI is stored the same way: source GLEIF and the time of the check, with no invented company. Tests pass a memory store. A local registry write runs only when `NORO_VERIFY_RECORD_SAVE=1` and `NORO_REGISTRY_DATABASE_URL` is a loopback database. There is no schema migration and no production write. The Marketplace remains a dataset store. A dataset may cite a shared id. It does not become a company table.

Two checks for the same LEI at the same time share one GLEIF call and one save. A stored record is returned as-is until a caller asks for a new check. That new check keeps the original retrieval time in `previousRetrievedAt` and puts the new time in `retrievedAt`. A failed save is tried once more. If it still fails, the fresh answer is returned with `saveFailed: true` and is not treated as stored.

## Not in this step
- Pointing a lead or a commerce store at the id.
- A Companies House client, API key, or bulk file.
- Stripe test or live checkout.
- A database migration, a production write, or a deploy.
- A second MissionEngine.
