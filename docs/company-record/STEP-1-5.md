# Step 1.5 — Companies House lookup

Status: implemented locally on branch `verify-1-5-companies-house`. Not committed. Not pushed. Not merged. Not in production.

A UK company number uses the shared id `GB:CH:{number}`. `1234567` and `01234567` are the same company, `GB:CH:01234567`. The result keeps the Companies House source, the public company URL, the retrieval time, and the attribution line. Bulk download and resale stay off.

The second search for that number returns the stored result and does not read the source again. No request is sent when an approved reader is not configured. The live Companies House API was not called.

Files: `src/lib/noro-data/company-record/companies-house.ts`, `src/lib/noro-data/company-record/companies-house.test.ts`, and the Verify branch in `src/lib/noro-data/verify/run.ts`.
