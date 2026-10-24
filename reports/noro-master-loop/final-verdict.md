# N0RO Final Integration Loop — Final Verdict

## v12 — Implementation toward verified outreach (2026-10-13)

**Status: no email was sent and no outreach is possible yet.** v12 adds three things:

- 90-day contact retention, enforced everywhere.
- A one-message, owner-approved delivery test.
- A server-hosted MCP endpoint.

All three passed their tests and live local acceptance. Two things are still blocked:

- **Real email delivery.** The sender configuration file `providers.env` has not been created yet.
- **Live research.** No real company passed the identity and decision-maker gates. Hunter stays blocked by the owner's decision.

**Totals:** 0 Hunter requests and 0 credits used, 0 emails sent, nothing pushed or deployed.

### What actually executed

| Area | Status | What ran |
|---|---|---|
| Live research | **NOT MET** | 69 unique storefront domains screened (70 Wikidata lookups). 11 had a Wikidata entity; none had legal identity proven by two same-domain official pages. 0 qualified, 0 catalogue crawls, no gate weakened. `evidence/v12-live-research-screening.json` |
| Hunter | **BLOCKED** (owner decision: competing-service clause, written clarification requested) | No key configured, so the free `/v2/account` plan check did not run. 0 billable requests, 0 credits. Budget code now persists request and credit caps (`NORO_HUNTER_LOOKUP_CAP`, `NORO_HUNTER_CREDIT_CAP`), refuses duplicate requests, and refuses any billable call until a plan check under 24 h old has recorded the credits left. `scripts/noro-hunter-preflight.ts account --live` records that check. |
| Contact retention (N0RO policy: at most 90 days; not a Hunter grant) | **DONE locally** | Implemented and tested; the periodic sweeper ran in the server at each start. `evidence/v12-retention-last-sweep.json` |
| AI Native / ICP | **DONE locally, TEST-ONLY contact** | The 4 AI-native Postgres integration tests passed on the restored local database. The Hunter test now also proves that the persisted draft loses its expired contact. `evidence/v12-ai-native-pg.log` |
| MCP | **DONE locally over real HTTP** | Official `@modelcontextprotocol/sdk` 1.32.1 client against the running app: 20/20 checks before restart, 22/22 after, 20/20 on the final committed build. |
| Sending | **BLOCKED: provider not configured** | Test-delivery flow implemented. The live page shows the blockers and refuses to prepare. Nothing reached a provider. |

### The original seven gates (V4 definitions), re-checked in v12

These gates were defined before outreach was in scope. Passing them does not prove outreach.

| Gate | v12 status | Evidence |
|---|---|---|
| Claude artifacts found and audited | DONE (V4). Unchanged. | V4 section below |
| No duplicate or unnecessary implementation | **DONE, with one disclosed overlap.** The new HTTP MCP endpoint is a thin transport over the existing phase3 handler: no new storage or business logic. The loopback-only stdio bridge `scripts/noro-leads-mcp-server.mjs` (16 Claude tool names) still exists, so there are now two MCP transports with different tool names. Consolidating them is an owner decision. | `src/lib/noro-data/leads/phase3/mcp-server.ts` |
| Existing website connected | DONE. The new `/data/outreach/test-delivery` page uses the same workspace shell and session. | `evidence/v12-test-delivery-final.png` |
| One mission works end-to-end | DONE locally up to a persisted DRAFT, with a TEST-ONLY contact only. With real data the path stops at the contact step. | `evidence/v12-ai-native-pg.log` |
| Lead research and qualification integrated | DONE in code. Live run: 0 of 69 qualified. | `evidence/v12-live-research-screening.json` |
| Durability and tenant isolation proven | DONE. v12 adds four checks: MCP cross-tenant read and write denial over real HTTP, refusal of tenant selection in arguments, revoked-key rejection, and test-delivery state plus a fresh retention sweep after app restart. | `evidence/v12-acceptance-run.json`, `evidence/v12-acceptance-after-restart.json`, `evidence/v12-acceptance-final.json` |
| Final tests and evidence report completed | DONE for v12 (checks below). | this section |

### Additional gates (new in v12)

| Gate | Status | Detail |
|---|---|---|
| Live research | **NOT MET** | No company proved identity plus a current decision maker from permitted public sources. Catalogue-change signals were not attempted, because one snapshot does not prove a change. |
| Real email delivery | **NOT MET** | Provider accepted: no. Provider delivered: no. Inbox receipt confirmed: no. The provider was never called. |

### Contact retention, as implemented

**Which contacts are covered.** A contact is covered when it carries the `ttl_cache_noro_owned` storage policy. For Hunter the effective period is the shorter of the vendor's stated cache period (none recorded) and N0RO's 90-day ceiling (`contactRetentionSeconds`). The Hunter licence entry still records `storagePermitted: false` and `LEGAL_TERMS_UNVERIFIED`, so Hunter stays blocked.

**What happens at expiry** (`src/lib/noro-data/outreach/contact-retention.ts`):

- **Leads:** the address and contact provenance are cleared, and the lead gets the `CONTACT_CACHE_EXPIRED` blocker.
- **Messages:** recipient, target address, wire body, unsubscribe token and reply address are cleared. APPROVED or QUEUED messages return to DRAFT, so no approved payload is kept. SENDING messages become FAILED.
- **Approvals** that include an expired message are revoked.
- **Other copies:** remaining copies of the address are replaced with `[contact removed: retention period ended]` in subjects, bodies, evidence, events, approvals, operations, replies, credits and Smartlead receipts.
- **Kept:** non-contact draft text and history. The retention log stores counts only, no addresses.
- **Exceptions:** a contact with no expiry date is treated as expired. An address still held under a current, lawful record elsewhere is not scrubbed there.

**Where it is enforced:**

- every repository read and every transaction;
- approval (`contact_expired_refresh_required`) and send (`contact_expired`);
- the Smartlead write path;
- an in-process periodic sweeper (`src/instrumentation.ts` → `retention-sweep.ts`; hourly by default, `NORO_CONTACT_RETENTION_SWEEP_MS`). One sweeper runs per process with no overlapping runs; a busy or corrupt account file is reported by hash and the other files are still swept;
- a cron CLI (`scripts/noro-contact-retention-sweep.ts`, exit 2 on failures).

**Opt-out suppressions** are a separate list (address, scope, reason) and are never purged by retention. Keeping them still carries privacy obligations: minimal data, access control, and handling of erasure requests. Whether they must be kept indefinitely depends on jurisdiction and is not claimed here.

**Tests:** `contact-retention.test.ts`, 7/7. They cover:

- the boundary (1 ms before expiry nothing changes; exactly at expiry everything is removed);
- idempotency;
- read-time enforcement without writing, then persistence on the next transaction;
- refusal of approval and send through the real service;
- a sweep across a busy lease and an unreadable file;
- the sweeper starting once, never under tests, and disabled by `0`.

### One-message delivery test (`/data/outreach/test-delivery`)

This is not outreach. The existing cold-outreach path remains blocked by its own `resend_unsolicited_cold_outreach_prohibited` check.

**Configuration.** The flow reads only `NORO_OUTREACH_TEST_RECIPIENT`, `NORO_OUTREACH_TEST_OPERATOR_EMAIL` and `NORO_OUTREACH_TEST_DELIVERY_ENABLED`, plus `RESEND_API_KEY`, `RESEND_FROM` and `NORO_OUTREACH_POSTAL_ADDRESS`. The recipient is the inbox the owner gave for testing; it sits in a private chmod-600 file and is redacted from all evidence.

**Who can use it.** Only the configured operator's session. API keys, other accounts and cross-site POSTs are refused.

**What the operator sees.** The exact recipient, sender, subject and body: truthful identity, the reason for the message and the postal address, with no links or tracking.

**Approval and send:**

- Approval is bound to a SHA-256 digest of those four fields.
- Every gate is checked again at send: approval digest, unchanged configuration, suppression (account list and global store), the recipient not being a researched contact, and a sender DNS check under 1 h old (Resend domain API; DNS-only fallback for sending-only keys: DKIM `resend._domainkey`, SPF `send.`, DMARC).
- A durable SENDING checkpoint is written before the provider is called. The Resend idempotency key is `noro-test-delivery/<id>`.
- There is exactly one provider call per deployment. An ambiguous outcome (network error, 5xx, 429, or a crash after the checkpoint) becomes AMBIGUOUS and is never retried. A definitive rejection still uses up the allowance; resetting it is a manual operator action.

**Reported states.** These are reported separately: provider accepted, provider-reported delivered (from Resend `GET /emails/{id}`), and inbox receipt confirmed by the owner (`owner_attestation`; N0RO cannot see the inbox).

**Tests.** `test-delivery.test.ts`, 11/11, using fake transports for fault cases only. The live acceptance shows the gate refusing while the provider is unconfigured.

### MCP Streamable HTTP endpoint (`/api/v1/noro-data/leads/mcp`)

The endpoint is stateless JSON-RPC (`initialize`, `ping`, `tools/list`, `tools/call`; notifications get 202; GET gets 405) and requires a Bearer API key.

**Tools.** It lists the 13 phase3 registry tools: 7 real, 6 that return BLOCKED.

**How calls run.** Each call runs in-process through the existing `phase3Http`, so authentication, tenant, scopes, kill switches and rate limits are the same as for the REST pipeline. `accountId` or `authorization` arguments and cross-origin requests are refused.

**Defect found by live acceptance and fixed.** A `null` result was wrapped as the whole response envelope. It now stays `null`, with a regression test. The data had been tenant-scoped all along. The failing first attempt is kept as `evidence/v12-acceptance-attempt1-fail.json`.

### Checks run

| Check | Result | Evidence |
|---|---|---|
| New tests: retention, test delivery, MCP | 7/7, 11/11, 4/4 | in the suite logs |
| Leads + outreach + AI-native unit tests | 256 tests: 253 pass, 0 fail, 3 skipped (Postgres-only credit tests) | `evidence/v12-leads-outreach-ai-native-suite.log` |
| AI-native Postgres integration tests | 4/4 | `evidence/v12-ai-native-pg.log` |
| Full `npm test` (loopback `DATABASE_URL`, Commerce DB tests off) | 466 tests: 445 pass, 0 fail, 21 skipped. `docs/noro-commerce-phase1d-synthetic-results.json` unchanged (mtime and size identical). Without `DATABASE_URL`, 19 unrelated files fail at import (`src/lib/db.ts` requires it). | `evidence/v12-full-suite.log` |
| TypeScript | exit 0 (working tree, and each commit in a clean temporary worktree) | `evidence/v12-commit-closure.json` |
| ESLint, 27 changed files | exit 0; one existing unused-variable warning in untouched code in `outreach/service.ts` | `evidence/v12-eslint-changed-files.log` |
| `next build` | exit 0; routes include `/api/v1/noro-data/leads/mcp`, `/api/v1/noro-data/outreach/test-delivery` and `/data/outreach/test-delivery` | `evidence/v12-build-final.log` |
| Browser + MCP acceptance | run 20/20; after restart 22/22; final committed build 20/20 | `evidence/v12-acceptance-*.json`, `evidence/v12-test-delivery-*.png` |

### Incident during v12: local Postgres stopped (fixed, no data loss)

**Cause.** Installing the MCP SDK into the shared tools folder `/private/tmp/noro-master-loop-v4-tools` pruned packages that folder's `package.json` did not list. That included the embedded Postgres binary and playwright-core. With its binary gone, the running server (port 55459) lost a backend process to SIGKILL and could not restart.

**Fix.** The same Postgres version (16.14) was reinstalled and the disposable cluster restarted on its unchanged data directory. Normal crash recovery completed (WAL redo, end-of-recovery checkpoint). All three packages are now saved in that folder's `package.json`, so this cannot recur. `evidence/v12-postgres-incident.log`

### Researched-prospect cold email: not prepared

No researched prospect exists: 0 companies qualified, and Hunter is blocked. These checks would apply before any such send:

- An evidence-backed draft from a qualified lead, with contact provenance under its retention period.
- Truthful sender identity and postal address, with no invented relationship and no unsourced personalization.
- A working opt-out: the production unsubscribe page must resolve tokens from the production database. A link generated locally would not work.
- Suppression checks.
- The owner's explicit approval of that exact recipient and message.
- A sending provider whose terms permit unsolicited B2B email. **Resend's acceptable use policy prohibits it**, which is why that path is blocked regardless of configuration.
- The owner's decision on lawful basis for the recipient's jurisdiction.

### Commits (local only; nothing pushed or deployed)

| Commit | Content |
|---|---|
| `59228496dfd0` | Retention, Hunter budget and pre-flight, cron CLI, instrumentation, and the full import closure they need: 78 files from the previously uncommitted Leads, Commerce and outreach modules, plus `prisma/schema.prisma` and 6 migrations. |
| `b2314d0a13f1` | Test-delivery module, HTTP route, page and panel, with tests. It also includes three tracked files the session helpers need (`account-auth.ts`, `billing.ts`, `console-session.ts`), carrying their other uncommitted changes. |
| `d19d72c60009` | MCP endpoint and its existing phase3 dependencies, with tests. |

**How the commits were checked.** Each tree was built in a temporary index and typechecked in a clean worktree before committing. The committed trees match those verified trees exactly. Secret and personal-data scans were clean. The snapshot `refs/noro-snapshots/2026-10-13-before-ai-native-loop` → `dd2fd32` is intact. Nothing was reset, cleaned or stashed.

**Deployment readiness: NOT READY.**

- 485 uncommitted status entries remain (counted per directory by `git status --short`), including the Leads pipeline and outreach API routes and pages the running app uses.
- The Prisma migration history needs a baseline (finding from v8).
- The outreach state is file-based (`NORO_DATA_ROOT`), which is not durable on serverless.
- On serverless, the in-process sweeper is not reliable. Schedule `scripts/noro-contact-retention-sweep.ts` instead; read-time enforcement covers the gap in the meantime.

### Owner actions required

1. **To run the one test email:**
   - Create `/private/tmp/noro-master-loop-v4-db/providers.env` (chmod 600) with `RESEND_API_KEY`, `RESEND_FROM` (an address on a domain verified in your Resend account) and `NORO_OUTREACH_POSTAL_ADDRESS`. A sending-only key works: domain status is then checked through DNS records.
   - Tell me it exists.
   - I will restart the app, show you the exact preview, and send only after your explicit approval.
2. **Hunter:** forward Hunter's written answer on the competing-service clause. Until then Hunter stays blocked. Once it is cleared, add `HUNTER_API_KEY` to the same file for the free plan check.
3. **Cold outreach:** choose a sending provider whose terms permit unsolicited B2B email, and decide the lawful basis per target jurisdiction.
4. **MCP:** decide whether to keep both transports (stdio bridge with Claude names, HTTP endpoint with phase3 names) or consolidate them.

## v11 — No-cost licensing and retention pre-flight (2026-10-13)

**Status: pre-flight complete; live run NOT started. Hunter stays disabled and BLOCKED.** No API key was requested or read, no Hunter API call was made, no credits were spent, no real company was researched, and nothing was sent, migrated, deployed, committed, pushed, reset, cleaned or stashed. `licensing.ts` is unchanged (still +22 lines from v10).

### Hunter's terms (public pages only; the owner's plan was not seen)

Evidence: `evidence/v11-hunter-terms-review.json`, with URLs, HTTP status, SHA-256 and quotes. The raw HTML is archived outside the repository in `/private/tmp/noro-master-loop-v4-db/v11-hunter-terms/`. Pages: Terms of Service (updated May 23, 2024), Data Processing Agreement (October 22, 2025), privacy policy (April 13, 2026), pricing page.

| Licence field | What Hunter states | Status |
|---|---|---|
| Storage / caching / cache period | No limit stated. Contacts pass controller-to-controller; the customer is an independent controller who decides purposes and means (ToS §11, DPA §10.1). | NOT VERIFIABLE from Hunter. This is the owner's retention decision as data controller. |
| Attribution | No requirement found. | The current string is N0RO's own label. |
| Redistribution / multi-tenant use | No resale clause. The ToS forbids building "a similar or competitive service" without consent (§8) and sharing an account (§1). | NEEDS THE OWNER'S LEGAL JUDGEMENT: can one owner account serve other N0RO tenants? |
| Cost | Public prices: Free $0 (50 credits per month), Starter $49, Growth $149, Scale $299 per month. 1 credit per address found (none if not found); 0.5 per verification (none if the result is unknown). API is marked as included on all plans. | Owner's plan NOT VERIFIED. The only programmatic check is `GET /v2/account` (documented as free), which needs the key. |

So no licence permission was recorded: Hunter publishes no cache period to copy. `legal` stays `LEGAL_TERMS_UNVERIFIED`.

### Retention trace (account outreach file `NORO_DATA_ROOT/outreach/<sha256(accountId)>.json`)

| Where | Fields holding an account-scoped contact | Expiry handling today |
|---|---|---|
| Lead | `phase3.leads[].email` and `.contactProvenance` (person, email with `policy.expiresAt`, verification) | `purgeExpiredContacts` clears them, but **only when a research transaction runs**; it is not scheduled. |
| Draft | `messages[].recipient`, `target.email`, `target.name`, `target.title` and `target.provenance` (the full contact provenance) | **Not purged.** `createLeadDraft` refuses new drafts after expiry, but existing drafts keep the address. |
| Draft event | IDs and the evidence hash only | No address (checked by the audit). |
| Suppression | `suppressions[].email` | Kept deliberately so that opt-outs keep working; it should be exempt from any purge. |
| Hunter budget file | timestamps and call kinds only | No address. |

**Expiry behaviour for drafts and scheduled cleanup were NOT implemented**, because the retention period isn't verified (instruction 3). The new audit detects the gap: the synthetic test shows the lead purge clears the lead, but `DRAFT_RETAINS_EXPIRED_CONTACT` remains.

### New pre-flight code (untracked, offline except one approval-gated command)

- `src/lib/noro-data/leads/phase3/hunter-preflight.ts`:
  - `hunterLicensingPreflight` returns BLOCKED for missing terms and FAIL if the entry ever becomes shareable.
  - `hunterConfigPreflight` reports whether a key is present but never its value. It checks the cap against the owner-approved cap and reads the budget file.
  - `companyDraftGates` runs the `createLeadDraft` gates in order on local data, with a new `real_domain` gate that fails RFC 2606/6761 reserved test domains. Email discovery and verification are always NOT_CHECKED.
  - `auditContactRetention` reports contacts as 12-character SHA-256 prefixes, never as addresses.
  - `hunterAccountPreflight` makes the live `/v2/account` call and drops the account holder's name, email and team.
- `scripts/noro-hunter-preflight.ts` is the CLI: `licensing | config [--approved-cap N] | retention <account>|--all | company-gates <account> [company…] | account --live`.
  - `company-gates` refuses a database that isn't on loopback.
  - `account` refuses unless both `--live` and `NORO_HUNTER_PREFLIGHT_LIVE_APPROVED=1` are given. It was never run.
- `hunter-preflight.test.ts` has 7 tests on synthetic fixtures.

### Gate results on existing local data (all run with `HUNTER_API_KEY` removed from the environment)

| Gate | Result | Evidence |
|---|---|---|
| Hunter terms | BLOCKED: legal status unverified; storage, caching and cache period not recorded | `evidence/v11-preflight-licensing.json` |
| Hunter configuration | BLOCKED: disabled, no key, cap unset, budget 0 used, no budget file | `evidence/v11-preflight-config.json` |
| Retention, both local outreach files | 2 leads, 0 with an email, 0 drafts, 0 events, 0 findings | `evidence/v11-preflight-retention-all.json` |
| Company gates, v8 fixture account `acct_62f62800c4db7633` (2 resolved companies) | Signal company: identity, active signal, ICP, list and campaign PASS; **`real_domain` FAIL** (`.noro.invalid` fixture); decision maker FAIL (0 people). Quiet company: active signal FAIL as well. Both are not company-side ready. | `evidence/v11-preflight-company-gates-acct_62f62800c4db7633.json` |
| Company gates, v7 account `acct_bacd9203ea48a0bd` | 0 resolved companies | `evidence/v11-preflight-company-gates-acct_bacd9203ea48a0bd.json` |
| Email discovery / verification | NOT_CHECKED: need live Hunter calls | same |

No v11 JSON evidence file contains an `@`.

### Checks run

| Check | Command | Result |
|---|---|---|
| Pre-flight unit tests | `tsx --test src/lib/noro-data/leads/phase3/hunter-preflight.test.ts` (no database) | 7/7 PASS, `evidence/v11-preflight-unit-tests.log` |
| Leads and outreach regression | `tsx --test src/lib/noro-data/leads/phase3/*.test.ts src/lib/noro-data/outreach/*.test.ts` (no database) | 149 pass, 0 fail, 3 skipped (Postgres-only tests), `evidence/v11-leads-regression.log` |
| Type check | `tsc --noEmit -p .` | exit 0, `evidence/v11-preflight-tsc.log` |
| ESLint, the 3 new files | `eslint --no-cache …` | exit 0, `evidence/v11-preflight-eslint.log` |

No Commerce DB-backed tests were run, so `docs/noro-commerce-phase1d-synthetic-results.json` was not rewritten. The app (PID 54514, v10 build, Hunter off) was not restarted.

### What needs the owner's explicit decision or approval before any live run

1. **Retention period** for Hunter addresses (your controller decision; Hunter sets none). This value becomes `permittedTtlSeconds`, and the draft-expiry behaviour and scheduled purge would follow it.
2. **What happens to drafts at expiry:** scrub the recipient, name, title and provenance but keep the shell; delete the draft; or block approval. Plus whether suppressions stay exempt (recommended).
3. **Multi-tenant question:** whether your Hunter account may serve lookups for N0RO tenants other than you, given ToS §1 and §8. Until answered, the licence stays account-scoped and `legal` stays unverified.
4. **Plan confirmation:** either tell me the plan, or approve one free `GET /v2/account` call (`NORO_HUNTER_PREFLIGHT_LIVE_APPROVED=1 … account --live`), with the key supplied by you in the environment.
5. **A real target company:** one that passes identity, `real_domain`, active signal (two complete crawls with a change) and decision maker (Wikidata exact-website match with a current CEO or founder). None exists locally. Producing one needs a real storefront crawl and Wikidata reads, which are real-company research and were not done.
6. **The live lookup itself:** enable flag, key, cap ≤ the approved number (each contact uses up to 2 reservations). It costs at most 1 + 0.5 credits per contact.

Git: HEAD `718837291f55`, branch `codex/noro-intelligence-os-local`, 446 status entries. The only new entry is `scripts/noro-hunter-preflight.ts`; the two new `phase3` files sit under an already-untracked directory. 83 tracked files modified, 0 staged, 0 stashes; snapshot `dd2fd3241329` unchanged; no `.noro-data` in the worktree. `evidence/v11-git-state.txt`.

## v10 — Hunter.io contact source behind the per-account cache policy (2026-10-13)

**Status: implemented and proven with TEST-ONLY data up to a persisted DRAFT. No live Hunter lookup has run and no real draft exists. Hunter stays BLOCKED until the owner records Hunter's actual terms.** Owner decisions: Hunter for discovery and verification; a narrow per-account limited-cache policy; at most 3 live lookups. No paid call, real email, commit, push, deployment or migration.

### What changed and why

- **Existing gap.** `realRights()` required redistribution rights, and `LeadPipeline.research` never saved a lead whose contact wasn't `reusable_attributed`. A paid vendor contact could therefore never reach the draft gate. Apollo and Coresignal remain hard-excluded. Unknown sources default to not storable.
- **`licensing.ts`** (tracked; +22 lines, the only diff from the snapshot): optional `accountScopedOnly` on `SourceLicense`, and a `hunter` entry with `legal: LEGAL_TERMS_UNVERIFIED`, `storagePermitted: false`, `permittedTtlSeconds: 0`. **It stays blocked until the owner records the real terms.**
- **`providers.ts`.**
  - `realRights(source, reality, scope)`: shared scope behaves as before and additionally rejects account-scoped licences. Account scope requires `accountScopedOnly`, storage and caching permitted, a cache period greater than 0, and cleared legal status.
  - `accountScopedContactAllowed` requires `ttl_cache_noro_owned` with an expiry no later than the licence's cache period. `contactAllowed` uses it for account-scoped sources.
  - A Hunter-sourced *person* is always rejected (shared scope).
- **`pipeline.ts`.** Account-scoped contacts are saved only in the buying account's outreach state. `purgeExpiredContacts` deletes the address and provenance once the cache period ends: the lead goes back to `PERSON_FOUND` with `CONTACT_CACHE_EXPIRED`. It runs inside every research transaction. The draft gate already refuses expired contacts (`sourceAllowed`).
- **`hunter.ts`** (new).
  - Discovery uses `GET /v2/email-finder/found` (published addresses only, never generated) with the company's audited domain and the person's full name. It requires `source_type: found`, at least one http(s) source, valid syntax and the same domain. A 451 `claimed_email` or no match returns nothing; other errors fail loudly.
  - Verification uses `GET /v2/email-verifier`. Only `valid` + `smtp_check: true` + not accept-all + a verification date counts as VERIFIED. `accept_all` → CATCH_ALL, `invalid` → INVALID, webmail/disposable → RISKY, 202 → bounded polling then UNKNOWN, 451 → INVALID.
  - The key is sent only in the `X-API-KEY` header. A file-based hard cap (`$NORO_DATA_ROOT/providers/hunter-budget.json`, with a lock) reserves each call before it is made.
  - `hunterProvidersFromEnv` returns Hunter only when `NORO_HUNTER_ENABLED=1`, `HUNTER_API_KEY`, `NORO_HUNTER_LOOKUP_CAP` (1–10000) and `NORO_DATA_ROOT` are all set and the terms are recorded; otherwise the existing blocked providers stay in place.
- **Wiring:** the Leads pipeline route and the Mission Control runtime use `hunterProvidersFromEnv()`. With the default environment nothing changes.

### Evidence

| Check | Result | Evidence |
|---|---|---|
| Hunter unit tests (`hunter.test.ts`, no network) | 6/6 PASS | in `evidence/v10-leads-regression.log`. Covered: env and terms gating; found-only, same domain, inferred/mismatch/451 → none; key never in the URL; status mapping and 202 polling; persistent cap with no call after the cap; account-only rights, cache ceiling, no Hunter people; expiry deletion |
| Postgres end-to-end (`draft-path-hunter.pg.test.ts`, TEST ONLY: fixture company, fake Wikidata CEO, fake Hunter, terms recorded only inside the test) | PASS | `evidence/v10-ai-native-tests.log`. Path: audited identity, active signal, `PERSON_FOUND`, Hunter found + verified, `OUTREACH_READY`, then `createLeadDraft` → 1 `DRAFT` (no schedule, provider or sent time). Retry returns the same draft; the other tenant is refused; after the cache period the draft is refused and the contact is purged. The test removes its person rows and Wikidata attributes |
| Free live shape probe with Hunter's public `test-api-key` (dummy data, no credits) | `email-finder` 200 and `email-verifier` 200 with the fields the adapter reads; `email-finder/found` → 401 (the test key doesn't cover it) | `evidence/v10-hunter-test-key-probe.json` |
| AI-native + Postgres | exit 0; 68 tests, 68 pass | `evidence/v10-ai-native-tests.log` |
| Leads/outreach | exit 0; 163 tests, 160 pass, 3 skipped | `evidence/v10-leads-regression.log` |
| Commerce, no database | exit 0; 233 tests, 204 pass, 29 skipped (the database run was skipped: it rewrites the untracked phase1d results file, and Commerce is unchanged) | `evidence/v10-commerce-regression-nodb.log` |
| Licensing-adjacent (`youtube.test.ts`, `launch.test.ts`) | exit 0; 28 tests, 27 pass, 1 skipped | `evidence/v10-licensing-adjacent.log` |
| Typecheck / ESLint (8 touched files; `providers.ts` and `pipeline.ts` 0 before and after) | exit 0 / exit 0 | `evidence/v10-hunter-tsc.log`, `v10-hunter-eslint.log` |
| Build; restart; browser with Hunter off | `BUILD_EXIT=0`; PID 52230 stopped, 54514 started; resume PASS, 0 messages, 0 leads with email, no budget file | `evidence/v10-hunter-build.log`, `v10-hunter-off-resume.json` |

### Still required before any live lookup or real draft

1. **Hunter's actual terms**, from the owner's plan or agreement: may returned addresses be stored, and for how long? These go in the `hunter` licence entry. Until then the gate refuses every Hunter contact.
2. **Environment:** `HUNTER_API_KEY` (shell only), `NORO_HUNTER_ENABLED=1`, `NORO_HUNTER_LOOKUP_CAP=3`.
3. **A real target company** that meets every existing gate:
   - a Commerce storefront whose identity is corroborated by two official pages;
   - an active audited signal, which needs a catalogue change between two complete crawls, so a store crawled for the first time stays `NO_ACTIVE_SIGNAL`;
   - a Wikidata entry with that exact official website and a current CEO or founder.
   
   With a cap of 3, at most one contact can be found and verified (2 calls).
4. The `found` endpoint can only be confirmed with the real key, on the first real call.

Known limitations:
- Drafts keep the recipient address after the contact cache expires; whether that is allowed depends on Hunter's terms.
- Purging happens on research, not on a schedule.

Git: HEAD `718837291f55`, 445 status entries (tracked modified 82 → 83 because of `licensing.ts`), nothing staged, snapshot `dd2fd32` intact.

## v9 checkpoint — restart persistence, panel evidence, end-to-end draft path (2026-10-13)

**Status: persistence and panel acceptance PASS. The end-to-end draft path stops at the expected blocked state. No draft was created, no email was sent, and N0RO is not ready for cold email.** Nothing was committed, pushed, deployed, migrated or staged.

### Server and database actually used

- The only N0RO server was `next-server` PID 51082 on `127.0.0.1:3252`, built after the Wikidata people change. Nothing listened on port 3000. Only that PID was stopped; no `pkill`.
- Restarted with the project's local production command, not `npm run dev`:
  `next start -H 127.0.0.1 -p 3252` with `NORO_AI_NATIVE_LOCAL=1`, `NORO_AI_NATIVE_ROOT=/private/tmp/noro-ai-native/runtime-v4`, `NORO_DATA_ROOT=/private/tmp/noro-ai-native/data-v4`, and the secrets loaded only into the shell.
- New PID 52230; log `/private/tmp/noro-master-loop-v4-db/v9-app-restart.log` with no errors; HTTP 200.
- Database: the disposable `127.0.0.1:55459/noro_execution` (embedded Postgres, data directory `/private/tmp/noro-master-loop-v4-db/pgdata2`), the same one the earlier runs used.
- Test accounts: `acct_62f62800c4db7633` (v8 draft fixture) and the v7 fixture account; both use the saved browser states from those milestones.

### Claims in the requested template, checked against the repository

| Template claim | Verdict | What actually exists |
|---|---|---|
| `e2e/identity-panel.spec.ts`, Playwright test runner | FAIL (missing) | No `e2e/` directory and no Playwright config. Acceptance uses `playwright-core` scripts outside the repo: `/private/tmp/noro-master-loop-v4-db/v9-identity-resume.mjs`, `v9-v7-unresolved-resume.mjs`, `v9-e2e.mjs`. These are copies of the v7 and v8 scripts with unique v9 output names. |
| `[data-testid="identity-panel"]` selector | FAIL (missing) | The panel is `section[aria-labelledby="mc-identity-title"]` in `src/components/ai-native/MissionControl.tsx`; the screenshot uses that selector. |
| `CompanyIdentity` Prisma table | FAIL (does not exist) | No schema change. Links are stored on the mission ledger (`BusinessCase.identity`, file-backed under `NORO_AI_NATIVE_ROOT`). Companies come from the existing Commerce `COMPANY_RESOLUTION` assessments and `NoroDataEntity` rows. |
| `src/services/identity-linker.ts`, `src/routes/runtime.ts`, `src/ui/panels/IdentityPanel.tsx`, `tests/kernel.test.ts` | FAIL (paths missing) | Actual files: `src/lib/ai-native/runtime.ts` (`createIdentityLinker`), `src/lib/ai-native/director.ts` (`linkIdentities`), `src/app/api/ai-native/route.ts`, `MissionControl.tsx` (`IdentityPanel`), `src/lib/ai-native/kernel.test.ts`, `identity-link.pg.test.ts`, `draft-path.pg.test.ts`, `draft-path-people.pg.test.ts`. |
| "Fail-open if link not found" | FAIL (design is fail-closed) | Unmatched storefronts stay UNRESOLVED or AMBIGUOUS, get no company item, and cannot reach the draft gate. |
| "Linker called on every request" | FAIL | The linker runs only on the owner's explicit `link_identities` command (`confirm: true`); reads come from the ledger. |
| Tenant isolation | PASS | Tenant B gets 404 for link and research and sees neither the list nor the mission (`v9-e2e-acceptance.json`). |
| Identity link survives an app restart | PASS | See below. |
| Date "2026-10-11", HEAD `7188372`, "442 entries", "stray files: none" | FAIL (outdated) | Date 2026-10-13; HEAD `718837291f55`; 444 entries; new untracked work files listed under Git state. |

### Results

| Check | Verdict | Evidence |
|---|---|---|
| Restart, then resolved-identity acceptance (`tsx …/v9-identity-resume.mjs resume`) | PASS, exit 0 | `evidence/v9-identity-resume.json`: identity LINKED, 2 links unchanged, list entities unchanged, outreach 0 messages / 0 events / 2 leads / 0 with email, 0 browser errors |
| Restart, then unresolved-identity acceptance (`node …/v9-v7-unresolved-resume.mjs resume`) | PASS, exit 0 | `evidence/v9-v7-unresolved-resume.json`: `noro-fixture-store.noro.invalid` still UNRESOLVED (`resolved_without_canonical_company`) |
| Readable panel screenshot | PASS | `evidence/v9-identity-restart-panel.png`; text recorded in `v9-identity-resume.json` → `panelText` |
| Local end-to-end on the current build (`tsx …/v9-e2e.mjs run`) | PASS, exit 0, 11/11; ends in the blocked state | `evidence/v9-e2e-acceptance.json`, `v9-e2e-panel.png`, `v9-e2e-mission.png`. ICP created in the UI and approved; mission planned, approved and executed; shortlist saved and linked. Session draft → 403; key draft without confirmation → 400; confirmed drafts → 400 `phase3_request_blocked`. Leads: `COMPANY_ONLY`/`NO_EVIDENCED_DECISION_MAKER` and `BLOCKED`/`NO_ACTIVE_SIGNAL`. 0 messages; test key revoked |
| Verified contact → persisted draft | NOT VERIFIED (blocked) | No licensed email discovery source and no real verification provider. Wikidata people need a real audited company that Wikidata lists (`draft-path-people.pg.test.ts` proves `PERSON_FOUND` → `PERMITTED_CONTACT_UNAVAILABLE`) |
| AI-native + Postgres | PASS, exit 0; 67 tests, 67 pass | `evidence/v9-ai-native-tests.log` |
| Leads/outreach | PASS, exit 0; 157 tests, 154 pass, 3 skipped | `evidence/v9-leads-regression.log` |
| Commerce, no database | PASS, exit 0; 233 tests, 204 pass, 29 skipped | `evidence/v9-commerce-regression-nodb.log` |
| Commerce, with database | NOT RE-RUN | Commerce code is unchanged since the v8 runs, and every database run rewrites the untracked `docs/noro-commerce-phase1d-synthetic-results.json`, which stayed unchanged (16:29) |

Visible panel text after the restart:

```
Link canonical company identities — LINKED · 2 OF 2 RESOLVED · Re-checked 13/10/2026 17:11:18
noro-draft-62f62800-signal.noro.invalid | RESOLVED · Audited Commerce resolution of this exact domain | N0RO Draft Fixture Signal Limited · Website operator corroborated · registry not verified | NO DRAFTABLE CONTACT · Company eligible · people real · email discovery blocked · verification blocked · Blocked by: no evidenced decision maker · Missing: an evidenced decision maker; a licensed email discovery source; a real email verification provider
noro-draft-62f62800-no-signal.noro.invalid | RESOLVED · Audited Commerce resolution of this exact domain | N0RO Draft Fixture Quiet Limited · Website operator corroborated · registry not verified | NO DRAFTABLE CONTACT · Company no active signal · people real · email discovery blocked · verification blocked · Blocked by: no active signal · Missing: a licensed email discovery source; a real email verification provider
```

### Git state (`evidence/v9-git-state.txt`)

- Branch `codex/noro-intelligence-os-local`; HEAD `718837291f550cb28bb6a8fac541cd9a976039ad`.
- Snapshot `refs/noro-snapshots/2026-10-13-before-ai-native-loop` → `dd2fd32` (intact).
- 444 status entries: 82 tracked files modified or deleted, 362 untracked, 0 staged.
- Tracked diff: 82 files changed, +3455 / −2652.
- `.noro-data`: not present in the worktree. Local data lives under `/private/tmp/noro-ai-native/data-v4`.
- Wikidata person rows in the disposable database after the tests: 0.
- This checkpoint added the local test account's fourth ICP, mission and campaign, plus one revoked API key.

## AI-native loop milestone v8 — one complete, real-data-quality outreach draft (2026-10-13)

**Status: BLOCKED on a missing contact dependency. No draft was created and none was faked. N0RO is not ready for cold email.** The draft path works end to end up to the contact step. The browser and Postgres tests show that a saved mission shortlist resolves to an audited canonical company with an active, audited signal, is researched and stored as a Leads lead, and then stops at the existing draft gate because no real, verified decision-maker email can be obtained. Nothing was sent, committed, pushed, deployed or migrated. No paid provider was activated and no production data was touched.

### Update after the owner's decisions

The owner chose two things: on-demand Wikidata CEO and founder ingestion, with email and verification still blocked, and a separate scratch database for the migration history. **There is still no draft and no cold-email readiness.** The person source now exists, but email discovery and real verification remain the missing dependencies.

**Wikidata people (`src/lib/noro-data/leads/phase3/wikidata-people.ts`, `scripts/noro-wikidata-people.ts`):**

- **Gating and lookup.** Ingestion runs only for a company whose identity audit is valid in the caller's own account; another account gets `company_not_found`. The Wikidata organisation is found only through an exact official-website (P856) match against the company's audited domain, using SPARQL with http/https, www and trailing-slash variants; deprecated statements are ignored. There is no name search. Exactly one match is required, so 0 matches gives `NOT_FOUND` and 2 or more gives `AMBIGUOUS`. The organisation record is fetched again and its website must still match; an entity that is itself a person is refused.
- **Which people are kept.**
  - CEOs (P169) with no end date (P582) and founders (P112), up to 3 by default, with deprecated statements ignored.
  - Each must be a human (P31 = Q5) with no date of death (P570) and an English name.
  - A person already attached to a different company is never re-linked.
- **What is stored.** For each person, only the English name response is stored. The claims response used for the checks is kept only as a hash in the evidence. Every request is recorded as evidence (URL, time, SHA-256). Database writes happen only with `write: true`, under an advisory lock, and the CLI refuses `--write` in hosted environments.
- **Existing provider fix.** `OwnedPublicPeopleProvider` now ignores deprecated statements and CEO terms that have an end date, so a former CEO is no longer labelled "CEO".
- **Mission Control** shows "N evidenced decision maker(s) found" on the row.
- **Tests.**
  - Unit (`wikidata-people.test.ts`, TEST ONLY QIDs above the live range): current, ended and deprecated roles; deceased and non-human entries; ambiguous, missing and mismatched websites; no name-search URLs.
  - Postgres (`draft-path-people.pg.test.ts`):
    - a dry run writes nothing; the foreign tenant is blocked;
    - after a write, research moves from `COMPANY_ONLY`/`NO_EVIDENCED_DECISION_MAKER` to `PERSON_FOUND` ("CEO (as recorded by Wikidata)") blocked by `PERMITTED_CONTACT_UNAVAILABLE`;
    - the identity audit stays valid; the draft is refused with `real_outreach_ready_lead_required`; 0 messages;
    - a repeat run keeps 1 person row, and a cross-company person is skipped;
    - the test deletes its person rows and restores company attributes afterwards. A check found 0 `person:wikidata:*` rows and 0 companies with Wikidata attributes left behind.
- **Live check, read-only, no database (`evidence/v8-wikidata-live-probe.json`, names omitted).** `--probe-domain patagonia.com` gives FOUND Q1660552 with 1 founder; 1 candidate was skipped for `no_english_label`. `gymshark.com` gives FOUND Q56246099 with 1 founder. Each probe made a few GET requests to Wikidata, at no cost.
- **Not done in the browser.** Seeding a made-up Wikidata person into the browser account would show fixture data as REAL, because the existing provider labels all `wikidata` people REAL. The browser account has no real audited company that Wikidata could match. Running ingestion for a real company needs a real Commerce resolution first, which means crawling a real storefront.
- **Policy note.** The owned-source registry entry for `wikidata` (`owned-network/sources.ts`) still lists data classes company, domain and identifier and says "Not a bulk people dump". Ingestion stays on demand per audited company, but the registry was not changed to add `person`; that formal policy update is for the owner. Public CEO and founder names are still personal data under privacy law even when CC0.

**Commerce migration history (scratch database `noro_v8_migration_scratch` in the same disposable cluster; `noro_execution` untouched):**

- **The history can't be replayed as-is.** `prisma migrate deploy` on an empty Postgres database fails on the first migration (`type "datetime" does not exist`, `evidence/v8-scratch-migrate-deploy.log`). The first 6 migrations (`20260730194000_init` … `20260731204000_frontend_package_session`) are SQLite SQL, but `migration_lock.toml` says `postgresql`. None of the 18 later migrations references their tables.
- **Baselined instead.** Each of the 6 was marked applied with `prisma migrate resolve --applied` (all exit 0, `evidence/v8-scratch-migrate-baseline.log`), then `prisma migrate deploy` applied all 18 Postgres migrations (exit 0, `evidence/v8-scratch-migrate-deploy-baselined.log`). The scratch database was dropped and recreated once, between the failed first attempt and the baseline.
- **Commerce on the migrated scratch database** (`evidence/v8-scratch-commerce-regression.log`): 233 tests, **232 pass, 1 fail. All 7 append-only tests now pass**, which confirms they failed only because the triggers were missing.
- **The remaining failure is load-related.** The 100/500/1000/5000-product publish test exceeded Prisma's 30-second transaction timeout (about 44 seconds). Run alone it passes in 21.2 s with triggers (`v8-scratch-commerce-scale-isolated.log`) versus 14.5 s without them (`v8-nontrigger-commerce-scale-isolated.log`), so the triggers add about 45%. A second full run (`v8-scratch-commerce-regression-run2.log`) gave 231 pass, 2 fail: the same timeout, plus the SYNTHETIC 500-store test's median-latency threshold (502.8 ms against `< 500`), which passed in the other two runs.
- **Capacity risk.** Large catalogue publishes under concurrent load can exceed the 30 s transaction limit once the production triggers are present. This needs a capacity decision; it was not changed.
- **Fixed-name results file.** `src/lib/noro-data/commerce/phase1d-scale.test.ts` writes `docs/noro-commerce-phase1d-synthetic-results.json` (untracked) on every database-backed run. Every database-backed Commerce run in this loop, from v7 on, rewrote it. It now holds the latest run (`pass: false`, median 502.8 ms). Its earlier content isn't in the recovery snapshot or any other worktree; `docs/noro-commerce-phase2-files-changed.json` records the pre-loop hash `dc351af9…`.

| Check | Result | Evidence |
|---|---|---|
| AI-native + Postgres (now with `draft-path-people.pg.test.ts`) | exit 0; 67 tests, 67 pass | `evidence/v8-people-ai-native-tests.log` |
| Leads/outreach (now with `wikidata-people.test.ts`) | exit 0; 157 tests, 154 pass, 3 skipped | `evidence/v8-people-leads-regression.log` |
| Typecheck | exit 0 | `evidence/v8-people-tsc.log` |
| ESLint, 6 touched/new files | exit 1, only the existing `no-explicit-any` errors in `owned-people.ts` (the snapshot version has 6, now 5); new files clean | `evidence/v8-people-eslint.log` |
| Build | `BUILD_EXIT=0` | `evidence/v8-people-build.log` |
| Browser after rebuild | identified app (PID 45918) stopped, rebuilt, restarted (PID 51082); `v8-draft-acceptance.mjs resume` exit 0 | `evidence/v8-people-build-resume.json`, `v8-people-build-restart-panel.png` (first-restart copies kept as `v8-draft-resume-first-restart.json`, `v8-draft-restart-panel-first-restart.png`) |

### Exact missing dependency

A complete draft needs all three of these. The codebase has none of them:

1. **An evidenced decision maker (person source).** `OwnedPublicPeopleProvider` (REAL) only reads Wikidata CC0 CEO and founder records stored as `wikidataRawBody` on company entities. Nothing in the codebase ingested those records, so it always returned no people. **Resolved by the on-demand Wikidata ingestion described above.**
2. **A licensed email discovery source.** Only `BlockedEmailProvider` and `FixtureEmailProvider` exist. None of the licence-cleared sources (`frankfurter-ecb`, `wikidata`, `world-bank`, `noro-store`, `sec-edgar`, `openalex`) provides email addresses.
3. **A real email verification provider.** `RealEmailVerificationProvider` is `reality: 'BLOCKED'` and returns `UNKNOWN`. The draft gate needs `VERIFIED` from a REAL provider and rejects fixture or syntax-only verification.

Each of these needs a decision this loop may not make: buying a contact or verification API, SMTP probing of third-party mail servers (an external side effect), or adding Wikidata people ingestion, which is free and CC0 but would still need a data-rights and product decision about storing named individuals. Mission Control now names the missing items on each linked row ("Missing: an evidenced decision maker; a licensed email discovery source; a real email verification provider").

### Reproducible local test case

- `src/lib/ai-native/draft-path-fixture.ts` exports `seedDraftPathFixture`, tagged `N0RO_LOCAL_DRAFT_PATH_FIXTURE_ONLY`. It builds two storefronts on reserved `.noro.invalid` domains through the real `CommerceRepository.ingest`, `persistCompanyResolution` and `processStoreIntelligence`:
  - signal store: two catalogue snapshots one day apart and two official legal pages naming "N0RO Draft Fixture Signal Limited". This gives a RESOLVED, website-corroborated company with 2 audited signals.
  - quiet store: one snapshot. This gives a RESOLVED company with no signal.
- `scripts/noro-seed-local-mission-draft-fixture.ts` is the guarded seed. It requires `NORO_ALLOW_LOCAL_TEST_FIXTURE_SEED=1`, refuses hosted environments, requires the loopback `55459/noro_execution` database, checks `data_directory` against `NORO_LOCAL_TEST_DB_DATA_DIRECTORY`, requires an existing account, and refuses an account that already has stores. It ran once, for the new signup-provisioned account `acct_62f62800c4db7633`. A re-seed exits 1 (`account_already_has_commerce_stores`), and a run without the opt-in exits 1.
- Contact: there is no real contact, which is the missing dependency. The fixture-provider path is exercised only in the Postgres test. There the contact is recorded as `FIXTURE_ONLY` with blockers `REAL_ACCEPTABLE_VERIFICATION_REQUIRED` and `FIXTURE_ONLY_NOT_A_REAL_PROSPECT`, and it is never persisted or drafted.

### Acceptance results (user points 4–6)

| Case | Result | Evidence |
|---|---|---|
| Resolved path in the browser: ICP created in the UI, then mission, plan, approval, execution, shortlist with both domains, Save to Leads, Link company identities ("LINKED · 2 OF 2 RESOLVED") | PASS | `evidence/v8-draft-acceptance.json`, `v8-draft-panel.png`, `v8-draft-mission.png` |
| Linked list records | PASS: 2 storefront items plus 2 `company` items with `payload.companyId`, ≥2 identity evidence IDs and 64-hex content hashes; no `person` items | same |
| Missing contact | PASS: signal company is `ELIGIBLE`; lead `COMPANY_ONLY` with `NO_EVIDENCED_DECISION_MAKER`; email discovery `BLOCKED`, verification `BLOCKED` | same |
| Missing signal | PASS: quiet company `NO_ACTIVE_SIGNAL`, lead `BLOCKED` | same |
| Unresolved identity | PASS: the earlier fixture storefront stays UNRESOLVED (`resolved_without_canonical_company`) after an app restart; the integration matrix covers AMBIGUOUS and UNRESOLVED | `evidence/v8-regression-v7-resume.json`, `v8-regression-v7-restart.png` |
| Mission approval boundaries | PASS: `link_identities` before deliverable review → 409 `deliverable_review_required`; before saving → 409 `handoff_required` | `v8-draft-acceptance.json` |
| Draft approval boundaries | PASS: ICP approved by digest; session draft → 403 `forbidden_scope`; scoped API key without `confirm` → 400; confirmed draft for both leads → 400 `phase3_request_blocked`; key revoked afterwards (→ 401) | same |
| No draft without a real contact | PASS: 0 messages, 0 events, 2 stored leads, 0 with an email | same |
| Duplicate retries | PASS: three link runs, still 4 list items, 2 leads, 0 messages | same |
| Tenant isolation | PASS: tenant B gets 404 for link and research and sees neither the list nor the mission | same |
| Audit trail | PASS: `HANDOFF_RESERVED`, `HANDOFF_VERIFIED`, then 3 × (`IDENTITY_LINK_RESERVED`, `IDENTITY_LINKED`) | same |
| App restart | PASS: links, list items and outreach counts unchanged, zero page errors | `evidence/v8-draft-resume.json`, `v8-draft-restart-panel.png` |
| Postgres integration (`draft-path.pg.test.ts`) | PASS: ELIGIBLE and NO_ACTIVE_SIGNAL; the fixture contact is not persisted; all 3 draft attempts refused with `real_outreach_ready_lead_required`; 0 messages; repeat run adds nothing; foreign tenant denied | `evidence/v8-draft-ai-native-tests.log` |

### Commands and results

| Check | Command | Result |
|---|---|---|
| AI-native + Postgres | `NORO_COMMERCE_TEST_DATABASE_URL=<disposable> node_modules/.bin/tsx --test src/lib/ai-native/{kernel,cognitive,ledger-capacity}.test.ts src/lib/ai-native/{identity-link,draft-path}.pg.test.ts` | exit 0; 66 tests, 66 pass — `evidence/v8-draft-ai-native-tests.log` |
| Leads/outreach | `node_modules/.bin/tsx --test src/lib/noro-data/leads/leads.test.ts src/lib/noro-data/leads/phase3/*.test.ts src/lib/noro-data/outreach/*.test.ts` | exit 0; 155 tests, 152 pass, 3 skipped (opt-in credit tests) — `evidence/v8-draft-leads-regression.log` |
| Commerce, no database | `env -u NORO_COMMERCE_TEST_DATABASE_URL -u DATABASE_URL -u DIRECT_URL tsx --test` on the 21 Commerce test files | exit 0; 233 tests, 204 pass, 29 skipped — `evidence/v8-draft-commerce-regression-nodb.log` |
| Commerce, disposable database | same files with `NORO_COMMERCE_TEST_DATABASE_URL` | exit 1; 226 pass, **7 fail** — `evidence/v8-draft-commerce-regression.log` |
| ESLint | `node_modules/.bin/eslint --no-cache` on the 6 touched/new files | exit 0 — `evidence/v8-draft-eslint.log` |
| Typecheck | `node_modules/.bin/tsc --noEmit -p .` | exit 0 — `evidence/v8-draft-tsc.log` |
| Build | `env -u DATABASE_URL -u DIRECT_URL NORO_AI_NATIVE_LOCAL=1 node_modules/.bin/next build` | `BUILD_EXIT=0` — `evidence/v8-draft-build.log` |
| Browser acceptance | `NORO_PLAYWRIGHT_CORE_PATH=… node_modules/.bin/tsx /private/tmp/noro-master-loop-v4-db/v8-draft-acceptance.mjs run` | exit 0, 11/11 PASS, no browser errors |
| Restart | identified app (PID 45172, `next start` v8 build) stopped and restarted (PID 45918), then `… resume` for v8 and the earlier unresolved-identity script | both exit 0 |

### The 7 database-backed Commerce failures

The same 7 tests fail every run, each with `Missing expected rejection`. Each one tries to update or delete an append-only Commerce row and expects the database to refuse:

- the observation, event and evidence durability test
- signal supersession
- concurrent replays
- discovery registry
- unpriced catalogues
- TEST-ONLY fallback metadata
- append-only assessments

A read-only check (`evidence/v8-commerce-schema-check.json`) shows `_prisma_migrations` absent, 0 user triggers and no `noro_commerce*` guard functions. The disposable database was built with `prisma db push`, which creates tables but skips the raw SQL in the 24 migrations. The guards these tests rely on are installed by these migrations:

- `20261004010000_noro_commerce_monitoring`: `noro_commerce_immutable` on observations, changes, discovery evidence, snapshots and evidence, plus no-truncate triggers.
- `20261006020000_noro_commerce_intelligence`: signal history.
- `20261007002500_noro_commerce_history_assessment`: `noro_commerce_assessment_immutable`.

This is an environment gap, not a product regression. Nothing was suppressed and no migration was applied. To confirm, apply the migration history to a separate scratch database and rerun the tests; that needs authorization.

### Known limitations and findings

- **Leads pipeline route origin check under local `next start -H 127.0.0.1`:** session POSTs are accepted only with `Origin: http://localhost:3252`, because the route compares against `new URL(request.url).origin`, which reports `localhost`. A real browser on `127.0.0.1` would get 403 `forbidden_origin`. The route was not changed. The acceptance script sends the localhost origin for that path.
- Two earlier attempts of the browser acceptance stopped at that check after creating an ICP and a mission. Those partial ICPs and missions remain in the local test account `acct_62f62800c4db7633`, and one of them performed an identity link before the passing run. Phase 3 leads are keyed deterministically, so there are still 2 leads.
- **Evidence overwrite:** rerunning the earlier milestone's resume script as a regression replaced `v7-identity-resume.json`, `v7-identity-panel.png` and `v7-identity-restart.png`, because that script uses fixed output names. The new files were regenerated from the same saved receipt and show the same results (LINKED, attempts 2, UNRESOLVED `resolved_without_canonical_company`, 0 messages). Copies of the rerun are saved as `v8-regression-v7-*`. The original screenshots are not recoverable.
- The company identities are website-corroborated, not registry-verified, and the domains are reserved fixture domains. This proves the code path, not the quality of any real prospect.

### Files changed this milestone

All new or changed files are in the untracked AI-native area or are new scripts. No Leads, Commerce or outreach source file was modified.

| File | Change |
|---|---|
| `src/lib/ai-native/contracts.ts` | optional `verificationProvider` on the draft path |
| `src/lib/ai-native/runtime.ts` | records the research result's verification provider |
| `src/components/ai-native/MissionControl.tsx` | draft-readiness cell shows people, email discovery and verification status plus "Missing: …" |
| `src/lib/ai-native/draft-path-fixture.ts` | new, the local fixture builder |
| `src/lib/ai-native/draft-path.pg.test.ts` | new opt-in Postgres test |
| `scripts/noro-seed-local-mission-draft-fixture.ts` | new guarded local seed |

Git: HEAD `718837291f550cb28bb6a8fac541cd9a976039ad`; 443 status entries (the earlier 442 plus the new seed script); nothing staged; snapshot `refs/noro-snapshots/2026-10-13-before-ai-native-loop` → `dd2fd32` intact.

## AI-native loop milestone — Mission shortlist → canonical company identity → outreach draft path (2026-10-13)

**Status: DONE locally for the identity link and the draft-path connection. The cold-email system is NOT complete:** no lead can reach a draft in this environment, because email discovery is wired as `BlockedEmailProvider` and no real verified contact exists. Nothing was committed, pushed, deployed, migrated or sent.

Workflow: saved mission shortlist (previous milestone) → owner runs **Link company identities** in Mission Control → for each storefront, the exact canonical domain is looked up in the caller's Commerce stores → the latest `COMPANY_RESOLUTION` is read → a RESOLVED `companyId` is re-audited by the existing `DatabaseCompanySource.load` (evidence hashes, `RESOLVES_TO` edge, domain entity, two distinct-hash official sources) → resolved companies get one `company` item with `payload.companyId` on the same Leads list (the field `createLeadDraft` checks) → the existing `LeadPipeline.research` runs for each resolved company with the same providers as the Leads pipeline route → result, blockers and audit events recorded on the mission.

### What was traced before coding

- The mission list items carried only `storefront:<domain>`; nothing linked them to a company, so the draft gate (`lead_not_in_owned_list`) could never accept them.
- The only store→company link is the Commerce `COMPANY_RESOLUTION` assessment plus the public `RESOLVES_TO` edge written by `persistCompanyResolution` (two official URLs with distinct hashes, explicit operator declarations, no name-only merging).
- `lead-discovery.ts` labels any `RESOLVED` payload as `WEBSITE_CORROBORATED`, even when `companyId` is null. The local fixture storefront is exactly that case, so the link step does not trust the mission's `identityStatus` label; it re-derives from the audited resolution.
- Draft requirements (`leads/phase3/draft.ts`): REAL `OUTREACH_READY` lead with a VERIFIED email from a REAL provider, ELIGIBLE company (valid identity audit + active valid signal), approved matching ICP, company on the campaign's list, idempotency key, three-email cap. None of these were relaxed.

### Acceptance criteria and results

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | A saved shortlist links to existing canonical identities. | PASS (fixture, real Postgres) | Integration test: RESOLVED storefront links to the `persistCompanyResolution` company ID, legal name, `WEBSITE_CORROBORATED`, its store ID and identity evidence IDs. |
| 2 | Supported matches retain provenance. | PASS | Company list item keeps `companyId`, linked storefronts with store IDs, identity evidence IDs, the storefront's source URLs/timestamps/content hashes, ICP fit, `linkedMissionId`, `missionIcpId`, limitations. |
| 3 | Ambiguous and unresolved matches stay unresolved. | PASS | Unit matrix (11 storefronts) and Postgres: conflicting operators → AMBIGUOUS; stores resolving to different companies → AMBIGUOUS; mirrored pages, no resolution, resolved-without-company, failed re-audit, missing store, tampered domain → UNRESOLVED. A storefront whose **name equals** the resolved company's legal name stays UNRESOLVED. Browser: the live fixture storefront is UNRESOLVED (`resolved_without_canonical_company`). |
| 4 | The draft path consumes resolved companies without duplicates. | PASS for the gate; **no live draft possible** | SYNTHETIC unit test: the existing `createLeadDraft` rejects with `lead_not_in_owned_list` before linking, creates exactly one DRAFT after linking (no schedule, no provider ID), and returns the same draft on repeat. Postgres: research records one REAL `BLOCKED` lead (`NO_ACTIVE_SIGNAL`, no email) and `createLeadDraft` refuses with `real_outreach_ready_lead_required`. |
| 5 | Cross-tenant access is denied. | PASS | Unit: `tenant_denied`, `case_not_found`, a foreign-tenant company context fails re-audit. Postgres: another account gets `store_not_found` and `load` returns null. Browser: tenant B gets 404 and sees neither mission nor list. |
| 6 | Repeats don't duplicate links, companies, lists or drafts. | PASS | Unit, Postgres (including a fresh database client) and browser: links are replaced, not appended; one company item per company; one list; lead upserted by deterministic ID; one draft per idempotency key. |
| 7 | Empty evidence, invalid identities and storage failures are handled honestly. | PASS | Dropped list write → `FAILED identity_link_unverified`, no research run, retry succeeds. Research failure → link stays RESOLVED with the error recorded. Missing list → `handoff_list_missing`; no Leads entitlement → `leads_entitlement_required`; no evidence → resolution never audits as valid. |
| 8 | Unit, integration and browser tests plus Leads and Commerce regression. | PASS, with one environment limitation | See commands below. The Commerce Postgres tests fail 7 append-only assertions because the disposable database has no migration triggers (pre-existing, not caused by this change). |
| 9 | An app restart preserves the shortlist and links. | PASS | `evidence/v7-identity-resume.json`, `evidence/v7-identity-restart.png`. |

### Commands and results

| Check | Command | Result |
|---|---|---|
| AI-native suites + Postgres integration | `NORO_COMMERCE_TEST_DATABASE_URL=<disposable 127.0.0.1:55459/noro_execution> node_modules/.bin/tsx --test src/lib/ai-native/{kernel,cognitive,ledger-capacity}.test.ts src/lib/ai-native/identity-link.pg.test.ts` | exit 0; 65 tests, 65 pass — `evidence/v7-identity-tests.log` |
| Leads/outreach regression | same command as the previous milestone | exit 0; 155 tests, 152 pass, 3 skipped (opt-in credit tests) — `evidence/v7-identity-leads-regression.log` |
| Commerce regression, no database | `tsx --test` on all 21 `src/lib/noro-data/commerce/**/*.test.ts` files | exit 0; 233 tests, 204 pass, 29 skipped — `evidence/v7-identity-commerce-regression-nodb.log` |
| Commerce regression, disposable database | same files with `NORO_COMMERCE_TEST_DATABASE_URL` set | exit 1; 226 pass, **7 fail**, all `append-only` rejection assertions — `evidence/v7-identity-commerce-regression.log` |
| Why those 7 fail | read-only query on the disposable database | No `_prisma_migrations` table and zero triggers on every `NoroDataCommerce*` table: the database was created from the schema, not the migrations that install the append-only triggers. |
| Lint, touched files | `node_modules/.bin/eslint --no-cache` on the 7 touched/new files | exit 0 — `evidence/v7-identity-eslint.log` |
| Typecheck | `node_modules/.bin/tsc --noEmit -p .` | exit 0 — `evidence/v7-identity-tsc.log` |
| Build | `env -u DATABASE_URL -u DIRECT_URL NORO_AI_NATIVE_LOCAL=1 node_modules/.bin/next build` | `BUILD_EXIT=0` — `evidence/v7-identity-build.log` |
| Browser acceptance | `node /private/tmp/noro-master-loop-v4-db/v7-identity-acceptance.mjs run` | PASS: guards (other tenant 404, no confirmation 400, unauthenticated 401), UI link, unresolved does not bypass gates (list and outreach counts unchanged: 0 messages, 0 events, 0 leads), repeat, audit trail, tenant isolation, zero page errors — `evidence/v7-identity-acceptance.json`, `v7-identity-mission.png` |
| Restart acceptance | identified app (pid 42029, `next-server`) stopped and restarted, then `… resume` | PASS — `evidence/v7-identity-resume.json`, `v7-identity-restart.png`, `v7-identity-panel.png` |

Fixture vs live: everything above ran against the local disposable database and the fixture-labelled account `acct_bacd9203ea48a0bd`. The resolved-identity path is proven by the Postgres integration test (test-only accounts and `test-only.example` domains created through the real `CommerceRepository.ingest` and `persistCompanyResolution`), **not** in the browser: the browser account has no storefront with a canonical company, and seeding one would change existing local test data.

### Files changed this milestone

All in the untracked AI-native area; no Leads, Commerce or outreach file was modified.

| File | Change |
|---|---|
| `src/lib/ai-native/contracts.ts` | `IdentityLink`, `IdentityLinking`, `IdentityLinker`; `BusinessCase.identity`. |
| `src/lib/ai-native/director.ts` | `linkIdentities` (owner only; requires approved deliverable, saved handoff and unchanged digest; reserve → link → verify → record). |
| `src/lib/ai-native/runtime.ts` | `prismaIdentityReads`, `createIdentityLinker`; wired with `DatabaseCompanySource` and `LeadPipeline` using the Leads route's providers. |
| `src/app/api/ai-native/route.ts` | `link_identities` command, `confirm: true` required. |
| `src/components/ai-native/MissionControl.tsx` | "Link canonical company identities" panel. |
| `src/lib/ai-native/kernel.test.ts` | 3 tests: director flow, linker matrix, SYNTHETIC draft-gate test. |
| `src/lib/ai-native/identity-link.pg.test.ts` | New opt-in Postgres integration test (skipped without `NORO_COMMERCE_TEST_DATABASE_URL`). |

### Still blocked or limited

- **No draft can be created for a real prospect.** Email discovery is `BlockedEmailProvider` and email verification reports `BLOCKED`, so no lead becomes `OUTREACH_READY`. Enabling a provider is a cost and data-rights decision for you.
- Resolved companies also need an active, audit-valid Commerce signal to be ELIGIBLE; the Postgres fixture has none, so research reports `NO_ACTIVE_SIGNAL`.
- The disposable database lacks the migration-installed append-only triggers, so local runs do not enforce immutability at the database level. Fixing it means applying migrations to that database.
- `lead-discovery.ts` still labels RESOLVED-without-company as `WEBSITE_CORROBORATED`; the mission shortlist inherits that label. The link step corrects for it, but the label itself is unchanged (shared Commerce code).
- The Leads pipeline route still has no Leads entitlement check (unchanged; noted in the previous milestone).
- Registry verification is never claimed; the identity reads "Website operator corroborated · registry not verified".

### Next highest-priority task

Create one real, evidence-gated draft end to end on the local environment: a fixture storefront with a properly corroborated legal identity and an active audited signal, plus a decision on the contact source (a licensed provider, or owned public people records with real verification). Until a real verified contact exists, the draft path stops at the gate, as it should.

## AI-native loop milestone — ICP-grounded mission to a verified N0RO Leads list (2026-10-13)

**Status: DONE locally against the milestone definition.** The workflow below is connected through the UI, authenticated API, service layer, persistence and evidence path, and passed unit, regression, browser and restart acceptance on the disposable local environment. Nothing was committed, pushed, deployed, migrated or sent. All evidence is fixture-labelled; no live source, contact or email provider was used.

Workflow: owner intent (outcome contract) → linked ICP reloaded from the caller's account → hash-verified storefront evidence → ICP-fit qualification with explicit uncertainty → digest-bound plan approval → bounded execution → digest-bound deliverable approval → **owner-confirmed save of the approved shortlist to a N0RO Leads list** → re-read verification → audit events → visible in Mission Control and Leads → Lists.

### Reconciliation with the earlier audit

- Repo identity unchanged: `/Users/pc/noro-worktrees/codex-launch`, branch `codex/noro-intelligence-os-local`, HEAD `718837291f55`, 82 modified + 360 untracked status entries, no stash.
- **Correction:** the Leads ICP, discovery, phase3 pipeline, outreach service, Smartlead adapters, pipeline/outreach API routes and both MCP layers are all **untracked** here, not committed. Git cannot show whether they are live. The v68 production release record (`docs/noro-v68-release-shopify-verification.json`) states `outreachEnabled: false` and that production has no Commerce tables. Production parity for these modules is **unverified**.
- Recovery snapshot (source only, real index untouched): `refs/noro-snapshots/2026-10-13-before-ai-native-loop` → commit `dd2fd3241329`, 444 paths relative to HEAD (modified tracked files plus untracked `src/`, `scripts/`, `prisma/`, `public/`, report markdown). Excluded: `docs/` evidence corpora (~3.3 GB), archives, CSV prospect lists, compressed evidence, env/secret-like files. Restore a file with `git show dd2fd32:<path>`.
- Local services identified before restart: the 3252 Node server was the N0RO app started by the previous verification run; Postgres on 55459 is the disposable `pgdata2` cluster (left running, untouched).

### Completion matrix

| Capability | Source | State | Latest verified result | Constraints / blockers |
|---|---|---|---|---|
| Command / Mission Control UI | `src/components/ai-native/MissionControl.tsx`, `src/app/data/missions/page.tsx` | Implemented, local-only | Browser PASS (`evidence/v6-handoff-acceptance.json`) | Refuses to run on Fly by design (`assertLocalRuntime`). |
| Mission API | `src/app/api/ai-native/route.ts` | Implemented, local-only | Unauthenticated 401, cross-tenant 404, missing confirmation 400 | Loopback host/origin only; per-tenant rate limit (30). |
| Operate (director, skills, registry, ledger) | `src/lib/ai-native/{director,skills,registry,ledger}.ts` | Implemented | 33/33 kernel tests | Append-only JSONL ledger under `/private/tmp` only. |
| Navigate / Cortex | `product-intelligence.ts`, `cognitive.ts`, `reasoning.ts`, `domain-intelligence.ts` | Implemented, deterministic | 24/24 cognitive tests | No LLM calls; names not used in UI. |
| ICP definition + lifecycle | `src/lib/noro-data/leads/icp.ts`, `leads/phase3/icp-lifecycle.ts` | Implemented (untracked) | ICP saved through real UI in browser run; Leads regression 152 pass | `SavedIcp.status` is never updated; approval lives in phase3 state. |
| ICP-fit qualification | `src/lib/ai-native/skills.ts` | Implemented | Unit + browser PASS | Only country/region/domain can be evidenced from storefronts. |
| Mission → Leads list handoff | `director.ts` `handoff`, `runtime.ts` `createLeadsShortlistSink` | **Implemented this cycle** | Unit, browser, restart PASS | Storefront records only; no contacts; not sendable. |
| Prospect discovery | `leads/discover.ts`, Commerce `lead-discovery` | Partial | Fixture-only locally | Live sources unverified; Commerce tables absent in production. |
| Contacts / people | `leads/phase3/owned-people.ts`, discover enrichment | Partial | Not exercised | Paid enrichment requires explicit confirmation; none run. |
| Campaign drafts + sequences | `outreach/service.ts` `draft`, `leads/phase3/draft.ts` | Implemented (untracked) | Outreach/phase3 unit suites pass | Requires owned-list company + resolved, fresh, licensed contact. |
| Sender identity / provider readiness | `outreach/readiness.ts` | Implemented | Unit only | SPF/DKIM/DMARC, verified sender, postal address checked; no real provider configured. |
| Suppression, unsubscribe, bounce, complaint | `outreach/service.ts`, `webhook.ts`, `smartlead-webhook.ts` | Implemented | Unit only | Jurisdiction-specific legal review not done. |
| Approval before send | `outreach/service.ts` `approve`/`queue`/`runOne` | Implemented | Unit only | Digest-bound approval, batch ≤30/≤10 recipients, 10 sends/day, rate limits, kill switches. |
| Delivery / replies / outcomes | `outreach/webhook.ts`, `leads/phase3/reply.ts` | Implemented | Unit only | No live provider events. Production `outreachEnabled: false`. |
| Leads pipeline HTTP | `leads/phase3/http.ts` | Implemented | Regression pass | **No Leads entitlement check** (auth, scope, kill switch, rate limit present). Not changed: behaviour change to a shared route needs review. |
| Auth / tenant / billing / quotas | `account-auth.ts`, `console-session.ts`, `launch-quota.ts` | Implemented | Browser: trial quota enforced, tenant isolation PASS | Trial quota is per contract and never resets. |

### Claude MCP audit

Two MCP layers exist and overlap: the local stdio bridge `scripts/noro-leads-mcp-server.mjs` (loopback-only, session cookie or API key, 9 operational tools, 7 send/booking/budget/top-up tools hidden and BLOCKED, rejects caller-supplied `tenantId`/`accountId`/`actor`/`authorization`) and `src/lib/noro-data/leads/phase3/mcp.ts` (`NoroLeadsMcpAdapter`, pinned to `https://n0ro.com`, 7 real-backend tools and 6 BLOCKED, tested in `phase3.test.ts`). The archive's memory backend (synthesizes data) and HTTP backend (unimplemented) remain rejected.

| Criterion | Stdio bridge | Phase3 adapter |
|---|---|---|
| Real implementation | Yes; forwards to existing N0RO routes | Yes; forwards to the pipeline route |
| Validated schema | Type hints only (`additionalProperties: true`); validation happens in the backend routes | Backend validates |
| Auth / tenant | Server-verified session or API key; tenant arguments rejected | Bearer key; account arguments rejected |
| Side-effect safety | Draft/approve need `confirm: true`; draft needs an idempotency key; sending tools absent | Smartlead tools BLOCKED |
| Tests | Exercised only by the V5 browser harness | Unit tests in `phase3.test.ts` |

Not done this cycle: consolidating the two layers, and exposing the mission handoff through MCP.

### Slice 2 acceptance criteria (written before coding) and results

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Only the owner, only after deliverable approval, and only with the current deliverable digest; otherwise rejected with no store writes. | PASS | Unit: `role_denied`, `approval_stale`, `deliverable_review_required`, zero lists. Browser: 409 before approval, `approval_stale` for a wrong digest, 400 without `confirm`. |
| 2 | Every shortlisted storefront saved to one mission-specific list with evidence references, ICP fit, limitations; no contacts, nothing sent. | PASS | Browser: list item `company`, 64-hex content hashes, `https` sources, `icpFit` identical to qualification, zero `person` items. |
| 3 | SAVED only when a fresh re-read shows every account; otherwise FAILED with a reason. | PASS | Unit: a store that silently drops the write produces `handoff_unverified`. |
| 4 | Retries never duplicate lists or records; repeat after SAVED refused. | PASS | Unit: retry after failure and after a simulated crash mid-save leaves 1 list, 1 item. Browser and after restart: repeat returns 409 `handoff_already_saved`, item count unchanged. |
| 5 | Tenant-scoped; Leads entitlement required; no quota consumed. | PASS | Unit: `tenant_denied`, `leads_entitlement_required`. Browser: other tenant 404 and cannot see list or mission. Leads page shows trial usage 1/10 (the sources read only). |
| 6 | Audit trail; deliverable digest unchanged. | PASS | Events `HANDOFF_RESERVED`, `HANDOFF_VERIFIED`; `verify` still succeeds afterwards (unit). |
| 7 | Visible in Mission Control and Leads → Lists. | PASS | `evidence/v6-handoff-mission.png`, `evidence/v6-handoff-leads-list.png`. |
| 8 | Browser acceptance on a properly provisioned account, plus restart. | PASS | `evidence/v6-handoff-acceptance.json`, `evidence/v6-handoff-resume.json`. |

### Commands and results

| Check | Command | Result |
|---|---|---|
| AI-native suites | `node_modules/.bin/tsx --test src/lib/ai-native/kernel.test.ts src/lib/ai-native/cognitive.test.ts src/lib/ai-native/ledger-capacity.test.ts` | exit 0; 61 tests, 61 pass — `evidence/v6-handoff-tests.log` |
| Leads/outreach regression | `node_modules/.bin/tsx --test src/lib/noro-data/leads/leads.test.ts src/lib/noro-data/leads/phase3/*.test.ts src/lib/noro-data/outreach/*.test.ts` | exit 0; 155 tests, 152 pass, 0 fail, 3 skipped (opt-in PostgreSQL credit tests in `atomic-credits.test.ts`) — `evidence/v6-handoff-leads-regression.log` |
| Lint, touched files | `node_modules/.bin/eslint --no-cache` on the 8 ai-native files | exit 0 — `evidence/v6-handoff-eslint.log` |
| Typecheck | `node_modules/.bin/tsc --noEmit --incremental false` | exit 0 |
| Build | `NORO_AI_NATIVE_LOCAL=1 node_modules/.bin/next build` | `BUILD_EXIT=0` — `evidence/v6-handoff-build.log` |
| Browser acceptance | `node /private/tmp/noro-master-loop-v4-db/v6-handoff-acceptance.mjs` | PASS, 10 checks, zero page errors |
| Restart acceptance | app stopped and restarted, then `… v6-handoff-acceptance.mjs resume` | PASS |

### Files changed this cycle

All were already untracked, local-only AI-native files; no tracked production file was modified.

| File | Change |
|---|---|
| `src/lib/ai-native/contracts.ts` | `Handoff` record on a case; `ShortlistSink` interface. |
| `src/lib/ai-native/director.ts` | Optional sink; `handoff()` with reserve → write → verify → record, retry limit 3. |
| `src/lib/ai-native/runtime.ts` | `createLeadsShortlistSink` over the existing saved-list store, serialized with the existing Leads write lock, entitlement-checked; wired into the runtime. |
| `src/app/api/ai-native/route.ts` | `handoff` command requiring a 64-hex digest and `confirm: true`. |
| `src/components/ai-native/MissionControl.tsx` | "Save shortlist to N0RO Leads" panel with saved, failed and interrupted states. |
| `src/lib/ai-native/kernel.test.ts` | Two handoff tests. |

### Local environment changes

- New local account `acct_bacd9203ea48a0bd` created through the visible signup UI; given the labelled local trial entitlement and its own labelled fixture storefront with the existing guarded seed scripts. Earlier test accounts were not modified.
- Private, outside the repo: `v6-provision.mjs`, `v6-handoff-acceptance.mjs`, `v6-browser-state.json`, `v6-account.json`, `v6-handoff-receipt.json`, app logs, all under `/private/tmp/noro-master-loop-v4-db/`.
- `.next` rebuilt; app left running on 3252 with this build.

### Remaining limitations

- Saved storefronts are not draftable: outreach requires a resolved company identity and a licensed contact, so a campaign over this list would correctly report them unresolved.
- ICP fit can only evidence country, region and domain from storefront data.
- Only fixture data was used; live discovery, contact sources and email providers are unverified.
- The Leads pipeline route lacks a Leads entitlement check.
- Mission Control is local-only and cannot be deployed as is.

### Next highest-priority step

Resolve saved mission storefronts to N0RO company identities (the existing `companyId` link on Commerce stores and `DatabaseCompanySource`), so a mission list can feed the existing evidence-gated outreach draft path. That is the next link toward cold-email readiness and needs no provider or send access.

## Safe Completion slice 1 — ICP-grounded qualification in Mission Control (2026-10-12)

**Status: implemented and verified. Browser acceptance initially BLOCKED by local trial quota; PASSED on 2026-10-13 with a freshly provisioned account (see the milestone section above).** Nothing was committed, staged, pushed, or deployed. Sections after this one are the earlier V4 loop record and are kept unchanged as history; where they disagree with this section, this section is current.

### Implementation matrix

| Area | Source | Depends on | Status | Tests | Blockers |
|---|---|---|---|---|---|
| Command workspace (Mission Control) | `src/app/data/missions/page.tsx`, `src/components/ai-native/MissionControl.tsx`, `src/app/api/ai-native/route.ts` | `runtime.ts` local gate, account session | Local-only milestone. Seven screens; route accepts only loopback host/origin `127.0.0.1:3252`. | Browser: V5 fixture run (`evidence/v5-browser-acceptance.json`) | `assertLocalRuntime` refuses any `FLY_*` env, so it cannot run in a preview or production deploy. |
| Navigate (product guidance) | `src/lib/ai-native/product-intelligence.ts`, `cognitive.ts`, `CognitiveOperations.tsx` | Mission ledger, product graph hash | Working locally; interprets only supported intents, refuses navigation/outreach. | `cognitive.test.ts` (24) | The UI does not use the name "Navigate". |
| Cortex (evidence-grounded reasoning) | `src/lib/ai-native/reasoning.ts`, `domain-intelligence.ts`, `evaluation.ts` | Stored source evidence | Deterministic; hypotheses are labelled HYPOTHESIS. | `cognitive.test.ts`, `kernel.test.ts` | No live sources; fixture evidence only. |
| Operate (mission execution) | `src/lib/ai-native/director.ts`, `skills.ts`, `registry.ts`, `ledger.ts` | Plan and deliverable approvals, Leads quota | Working locally; five fixed steps, digest-bound approvals. | `kernel.test.ts` (31) | Uses the Leads trial quota; test accounts are nearly exhausted (see below). |
| Leads qualification and drafts | `src/lib/noro-data/leads/icp.ts`, `leads/phase3/*`, Commerce `lead-discovery` | Leads entitlement, phase3 ICP approval | ICP CRUD and phase3 pipeline exist; drafts need an approved ICP plus verified contact. | phase3 tests; V5 browser ICP create | `leads/phase3/http.ts` has no entitlement check of its own (flagged, unchanged). No evidence-backed draft run end-to-end. |
| Claude-derived components | `scripts/noro-leads-mcp-server.mjs` | Existing N0RO routes, session cookie/API key | MCP bridge adapted: 9 operational tools exposed, 7 send/booking/budget/top-up tools hidden and blocked. | V5 harness MCP checks | No live provider; see dispositions below. |
| Auth, tenant isolation, billing, quotas | `src/lib/noro-data/account-auth.ts`, `console-session.ts`, `launch-quota.ts`, billing contracts | Postgres, `NORO_AUTH_SECRET`/`SESSION_SECRET` | Session + quota enforcement observed in browser; trial quota fails closed. | Billing safety and quota tests in the full suite | Production-schema check vs. missing Commerce tables; see deployment blockers. |
| Persistence, recovery, audit ledger | `src/lib/ai-native/ledger.ts` (append-only JSONL per tenant digest), Prisma/Postgres | `NORO_AI_NATIVE_ROOT` under `/private/tmp/noro-ai-native/` | Restart/resume proven locally; journal rollover tested at reduced limits. | `ledger-capacity.test.ts` (4) | Filesystem ledger is local-only; no hosted durability design. |
| UI/API/browser acceptance | `scripts/noro-final-acceptance.mjs` (V5), `/private/tmp/noro-master-loop-v4-db/v6-icp-acceptance.mjs` (this slice) | Local app on 3252, retained Postgres on 55459 | V5: fixture-only pass. Slice 1: blocked by quota. | See below | Primary test account has no Leads trial units left. |

### Chosen slice and why

A mission linked to an ICP previously only stored the `icpId`; qualification ignored it. This slice makes the linked ICP actually narrow qualification, with per-criterion evidence status shown in the UI and bound by deliverable approval. It touches UI → authenticated API → service → tenant-scoped persistence → evidence → approval policy, reusing the existing ICP store (`listIcps`) and approval digest.

### Acceptance criteria (written before coding) and results

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | The linked ICP is reloaded from the caller's own store at qualify time; if it is missing the step fails closed with a visible blocker. | PASS (unit) | Test "a linked ICP unavailable to the tenant fails closed without qualifying candidates"; the loader rejects a tenant mismatch with `tenant_denied`. |
| 2 | Per-criterion check: country/region/domain against recorded evidence; every other criterion UNKNOWN. | PASS (unit) | Test "ICP fit compares only recorded country/domain evidence and leaves every other criterion unknown". |
| 3 | Candidates contradicted by evidence (NOT_MET) are excluded; UNKNOWN stays and is labelled; if none remain the mission is BLOCKED with a reason. | PASS (unit) | Test "linked ICP excludes candidates contradicted by recorded evidence and blocks honestly when none remain". |
| 4 | Missions without an ICP behave exactly as before. | PASS | All 27 pre-existing kernel tests and 28 cognitive/ledger tests unchanged and passing. |
| 5 | Schema accepts `icpFit` strictly and deliverable approval binds it. | PASS (unit) | Tampering `icpFit` after the deliverable decision is created makes approval fail with `approval_stale`. |
| 6 | UI shows ICP fit and uncertainty; the pre-existing MissionControl lint error is fixed; ESLint exits 0 on touched files. | PASS for lint/typecheck/build. **UI rendering NOT browser-verified.** | `evidence/v6-icp-eslint.log`, `v6-icp-tsc.log`, `v6-icp-build.log`. |
| 7 | Browser acceptance against the local disposable DB. | **BLOCKED** | See next section. |

### Exact commands and results

| Check | Command | Result |
|---|---|---|
| Baseline before changes | `node_modules/.bin/tsx --test src/lib/ai-native/kernel.test.ts src/lib/ai-native/cognitive.test.ts src/lib/ai-native/ledger-capacity.test.ts` | exit 0; 55/55 pass |
| After changes | same command | exit 0; 59 tests, 59 pass, 0 fail, 0 skipped — `evidence/v6-icp-tests.log` |
| Lint, touched files | `node_modules/.bin/eslint --no-cache src/components/ai-native/MissionControl.tsx src/lib/ai-native/{kernel.test,skills,registry,contracts,runtime}.ts` | exit 0 — `evidence/v6-icp-eslint.log` |
| Typecheck | `node_modules/.bin/tsc --noEmit --incremental false` | exit 0 — `evidence/v6-icp-tsc.log` |
| Production build | `NORO_AI_NATIVE_LOCAL=1 node_modules/.bin/next build` (DB env unset) | `BUILD_EXIT=0` — `evidence/v6-icp-build.log` |
| Route smoke on rebuilt app | `curl` GET `/api/ai-native` unauthenticated; GET `/` | 401; 200 |
| Repo-wide lint | not rerun | Still expected to exit 1 from pre-existing errors outside this slice (V5 `evidence/v5-eslint.log`). |

A build pass is not runtime proof, and unit fixtures are not live-provider proof.

### Browser acceptance attempt (blocked)

With approval, the stale V5 app on 3252 was stopped, rebuilt with this slice, and restarted with local-only env (disposable DB, `NORO_AI_NATIVE_ROOT=/private/tmp/noro-ai-native/runtime-v4`, `NORO_DATA_ROOT=/private/tmp/noro-ai-native/data-v4`, no provider keys). The slice-only script `/private/tmp/noro-master-loop-v4-db/v6-icp-acceptance.mjs` (kept outside the repo; never writes V5 evidence) observed:

- ICP "N0RO ICP-fit Acceptance …" (Country code GB, Industry Software, Domain recorded) saved through the real Leads UI: HTTP 200, `ok: true`.
- Mission create, plan, request approval and plan approval: HTTP 200 each.
- The sources step failed closed with `leads_quota_exhausted`, so qualification and the ICP-fit column were never reached.
- Read-only quota check through the console API: primary test account 10/10 trial units used, tenant B 9/10, empty-source tenant 3/10 (no fixture evidence by design).

You chose not to change local test data (no quota reset, no fixture seeding into tenant B), so the result is recorded as blocked. Expected on the fixture storefront, once run: country UNKNOWN (fixture records no country), domain MET, industry UNKNOWN; the script asserts this.

Local side effects: two extra DRAFT ICPs and one FAILED mission on the primary local test account; `.next` rebuilt. A stray `.noro-data/behavior/` telemetry file written into the worktree by the first restart (before `NORO_DATA_ROOT` was set) was moved to `/private/tmp/noro-master-loop-v4-db/v6-stray-noro-data/`. Git status is back to the same 442 entries. The local app is left running on 3252 with the slice build; Postgres on 55459 was already running and was not touched.

### Files changed in this slice

All files below were already untracked before this slice; there is no git diff, so review the files directly.

| File | Change and reason |
|---|---|
| `src/lib/ai-native/contracts.ts` | Added `IcpCheck` and optional `Candidate.icpFit` so qualification can carry per-criterion status. |
| `src/lib/ai-native/registry.ts` | Strict, bounded schema for `icpFit` (11 known criteria, 3 statuses) so skill output stays validated. |
| `src/lib/ai-native/skills.ts` | `icpFit()` comparator; `IcpLoader`; qualify step reloads the ICP, excludes NOT_MET, records limitations, fails closed when the ICP is missing or nothing remains. |
| `src/lib/ai-native/runtime.ts` | Tenant-checked ICP loader reusing the existing `listIcps` store. |
| `src/lib/ai-native/kernel.test.ts` | Four new tests; removed two unused imports (pre-existing lint errors). |
| `src/components/ai-native/MissionControl.tsx` | "ICP fit" column with MET / NOT MET / NOT EVIDENCED badges and an explanation; initial snapshot load rewritten to set state only in an unmount-guarded promise callback (the pre-existing lint error); removed unused `FileText` import. |
| `src/components/ai-native/mission-control.css` | `.mc-icp-fit` list layout. |
| `reports/noro-master-loop/final-verdict.md`, `progress.md` | This record. |
| `reports/noro-master-loop/evidence/v6-icp-{tests,eslint,tsc,build}.log` | New receipts; no V4/V5 receipt was overwritten. |

During verification one wording bug was found and fixed: the qualify limitation originally claimed "This ICP is not approved" from `SavedIcp.status`, but that field is always `DRAFT`. ICP approval is recorded separately in the Leads phase3 state, so the note now says ICP fit narrows research only and outreach drafts still require ICP approval in N0RO Leads, which `phase3/pipeline.ts` enforces.

### Claude-derived components

| Component | Disposition | Reason |
|---|---|---|
| Archive `MemoryBackend` (`/Users/pc/Downloads/n0ro-outbound-mcp.zip`) | Rejected | Synthesizes data; would present fake records as real. |
| Archive `HttpBackend` | Rejected | Explicitly unimplemented stub. |
| MCP tool surface | Adapted locally (`scripts/noro-leads-mcp-server.mjs`) | 9 operational tools mapped to existing N0RO routes; `preview_emails`, `approve_first_batch`, `launch_campaign`, `send_reply`, `book_meeting`, `reallocate_budget`, `top_up` hidden and return BLOCKED. Caller identity comes only from the verified session/API key. |

Slice 1 integrated no new Claude component.

### Known limitations

- Storefront evidence can confirm only country, region and domain. Industry, company class, ticker, multi-source, topics, people role, target company and keywords always show NOT EVIDENCED, because the Commerce leads context returns `industry: null` and stores carry no such facts.
- Country normalization is deliberately narrow (two-letter codes; "UK"/"United Kingdom" → GB). Anything else becomes UNKNOWN, so the candidate is kept and labelled rather than wrongly excluded.
- The ICP-fit UI has not been seen in a browser; only compilation, lint and typecheck cover it.
- All mission evidence is fixture/synthetic. No live source or provider has been exercised.
- `npm test` uses a glob that misses some test files; the V5 "448 tests" figure is a subset.

### Deployment blockers

1. Mission Control is local-only by construction (`assertLocalRuntime` refuses `FLY_*`, requires the loopback DB and a `/private/tmp` ledger). A preview needs a reviewed hosted runtime design (durable ledger, DB identity check) before any deploy.
2. `scripts/noro-start.sh` runs `apply-noro-data-sql.js --check-only`; production is missing the Commerce tables that the new migrations create, so the container would refuse to start until migrations are reviewed and applied.
3. The six untracked Commerce/billing migrations are not idempotent and have not been reviewed against production.
4. `leads/phase3/http.ts` lacks its own Leads entitlement check.
5. Production is ahead of Git: the deployed app was built from an uncommitted tree; nothing here is committed.
6. Repo-wide ESLint exits 1; running every test file (not just the npm glob subset) showed 60 known failures in the audit.
7. `.env.example` omits `NORO_AUTH_SECRET`/`SESSION_SECRET`, `STRIPE_SECRET_KEY` and `NORO_DATA_ROOT`.

### Preview deployment checklist (prepared only; nothing deployed)

- **Env vars:** `DATABASE_URL`, `DIRECT_URL` (preview DB, never production), `NORO_AUTH_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, Stripe **test** keys only (`STRIPE_SECRET_KEY`, `STRIPE_TEST_WEBHOOK_SECRET`), `NORO_DATA_ROOT` on a persistent volume. Leave `OPENAI_API_KEY`, `RESEND_API_KEY`, Smartlead and live Stripe keys unset.
- **Migrations:** review each of the six new migrations for idempotency and lock impact; apply to a preview DB clone first; confirm `apply-noro-data-sql.js --check-only` passes there.
- **Security:** confirm Mission Control stays disabled (503) in preview; add the phase3 entitlement check; verify the session secret is set and unique per environment; confirm the outbound MCP tools remain blocked.
- **Smoke tests:** `/`, `/auth`, `/data`, `/data/billing`, `/api/health` → 200; `/api/ai-native` unauthenticated → 401/503; Leads ICP create on an entitled test account; no checkout or send triggered.
- **Rollback:** record the current Fly release/image before deploying; `fly releases` + redeploy the previous image; migrations must be additive so rollback needs no down-migration.

### Next single highest-priority task

Get browser proof of the ICP-fit UI on an account that legitimately has Leads trial capacity: provision a fresh local test account through the supported signup flow, then give it the guarded local entitlement and labeled fixture using the existing seed scripts (with your approval), and run `v6-icp-acceptance.mjs` against it. Until then, slice 1 is unit-verified only.

---

## Historical record — V4 Final Integration Loop

**Verdict: PARTIAL — 5/7 gates verified.** The local authenticated website, mission, persistence, API/MCP bridge and campaign-draft subset were exercised against a disposable PostgreSQL database, running N0RO app, real browser, and actual MCP stdio client. ICP-backed evidence qualification and a complete evidence-grounded mission remain blocked by the existing Leads entitlement policy. This is not a 100/100 integration.

## Repository and delivery state

- Worktree: `/Users/pc/noro-worktrees/codex-launch`
- Starting HEAD and final HEAD: `718837291f550cb28bb6a8fac541cd9a976039ad`
- Branch: `codex/noro-intelligence-os-local`
- No commit was created. No files were staged. No push occurred.
- The worktree was extensively dirty before this loop. Pre-existing tracked and untracked changes were preserved; none were staged or committed. Their ownership/scope remains ambiguous.
- This loop added the local adapters/harness `scripts/noro-leads-mcp-server.mjs` and `scripts/noro-master-loop-browser.mjs`, plus updates/new receipts in `reports/noro-master-loop/`. It did not modify project package manifests/lockfiles, application routes, auth, billing, Prisma schema, or persistence implementation.
- No deployment, production database, hosted Supabase, external account, paid AI, sending, or payment was used.

## Seven-gate evidence matrix

| Gate | Status | Implementation/evidence | Remaining work |
|---|---|---|---|
| Claude artifacts found and audited | **DONE** | Claude archive source reviewed; MCP bridge maps tool names to existing N0RO routes. `evidence/v4-browser-prepare.json` | No real-source/provider coverage. |
| No duplicate or unnecessary implementation | **DONE** | Bridge uses existing console, Leads, campaign and outreach routes; no second database/backend. MCP campaign became visible on the existing website. `evidence/v4-browser-prepare.json`, `evidence/v4-browser-resume.json` | None for data-store duplication. |
| Existing website connected to Intelligence OS | **DONE** | Existing Intelligence-to-Command/Mission Control link opened in authenticated browser. `evidence/v4-browser-resume.png` and `.json` | Leads entitlement blocks later workflow. |
| One mission works end-to-end | **IN PROGRESS** | Auth, mission creation, approval rejection, no executed action, duplicate retry 409, restart/reopen same mission all passed. `evidence/v4-browser-prepare.json`, `evidence/v4-browser-resume.json` | Evidence attachment, provenance-grounded reasoning, qualification and proposed-action path not completed. |
| Lead research and qualification integrated | **BLOCKED** | Existing UI/API and MCP mappings are present; fresh local account received the actual `trial_required` response. `evidence/v4-browser-prepare.json` | Need a supported local-only Leads entitlement fixture that preserves server authorization; then run ICP/evidence/prospect qualification and draft acceptance. |
| Durability and tenant isolation proven | **DONE** | App restart recovered same mission; PostgreSQL-backed campaign survived restart; API and MCP tenant B read/write attempts for tenant A campaign were denied; database stop/start/reconnect succeeded. `evidence/v4-browser-resume.json`, `evidence/v4-browser-prepare.json`, `evidence/v4-db-reconnect.json` | Only exercised records/paths are proven; no physical 512 MB journal test. |
| Final tests and evidence report completed | **DONE** | 19 modules, full suite, TypeScript, changed-script lint/syntax checks, build output and route smoke recorded below. | 21 opt-in commerce DB tests skipped and disclosed; build shell exit marker not retained. |

## Claude archive and MCP tool disposition

Archive reviewed: `/Users/pc/Downloads/n0ro-outbound-mcp.zip`. The archive README claimed 13 tools; actual `src/server.ts` registers 15. Its memory backend synthesizes data, and its HTTP backend is explicitly unimplemented. Neither backend was imported.

N0RO’s local MCP server exposes those 15 names plus `leads_draft` (16 names total). Caller identity comes from the verified N0RO session cookie or issued account API key; `tenantId`, `accountId`, `actor`, and authorization arguments are rejected. The bridge contacts only `http://127.0.0.1:3252` and uses existing routes.

| Tool | Disposition in this integration | Verification / limit |
|---|---|---|
| `create_campaign` | **Adapted/reused** — existing N0RO local campaign draft by name | Created through MCP, persisted and displayed by website; Claude research/budget fields are not implemented. |
| `get_icp` | **Reused** — caller-scoped existing ICP service | Invocation fails closed for unentitled account (`trial_required`); successful ICP retrieval not verified. |
| `approve_icp` | **Reused** — existing digest+confirmation approval route | Route mapping/discovery present; successful approval not verified because no eligible ICP exists. |
| `list_prospects` | **Reused** — existing caller-scoped Leads list | Real invocation returned caller-scoped empty state; no prospect was fabricated. |
| `preview_emails` | **Disabled** | No exact current N0RO preview contract. |
| `approve_first_batch` | **Disabled** | Batch sending/outbound authorization outside safety boundary. |
| `launch_campaign` | **Disabled** | Real outreach prohibited; invocation returned `BLOCKED`. |
| `pause_campaign` | **Reused** — existing campaign disable service | Route mapping present; no successful disable invocation claimed. |
| `get_stats` | **Reused and integration-tested** — existing N0RO analytics | Read an existing website-created campaign through MCP. |
| `list_replies` | **Reused** — existing console inbox | Route mapping present; no real reply data was seeded or claimed. |
| `send_reply` | **Disabled** | Real sending prohibited. |
| `book_meeting` | **Disabled** | External booking outside scope. |
| `reallocate_budget` | **Disabled** | Financial/budget mutation outside scope. |
| `get_credits` | **Reused** — authenticated console snapshot | Route mapping present; no financial action. |
| `top_up` | **Disabled** | Financial transactions prohibited. |
| `leads_draft` (N0RO addition) | **Reused** — existing evidence-backed draft route with explicit confirmation/idempotency | Not executed: no eligible evidence-backed prospect due entitlement/source gap. |

No unsupported archive functionality is claimed as complete. Sending remains disabled even after any approval. Campaign drafts exercised here are local N0RO campaign records, not evidence of real prospect research or outreach.

## Local setup and execution

Reproducible startup/shutdown instructions are in [local-setup.md](local-setup.md). Installed tools stayed outside the project under `/private/tmp/noro-master-loop-v4-tools`: PostgreSQL 16.14, `pg@8.16.3`, Playwright Core 1.64.0; existing Chrome 150.0.7871.125 was used. No project dependency or lockfile changed.

The isolated DB was `noro_execution` on loopback `127.0.0.1:55459`, data directory `/private/tmp/noro-master-loop-v4-db/pgdata2`. Generated credentials and auth/session state remain private and are omitted. The schema was applied with existing `npm run db:push`, after identity verification. Receipt: `evidence/v4-db-push.log`.

Supported local signup through the visible `/auth` email/password flow worked without Supabase configuration. The server’s missing-Supabase warning did not block that flow; no hosted Supabase connection or forged session was used. Fresh `.invalid` accounts were created. The browser used the actual app at `127.0.0.1:3252`; external browser URLs were blocked by the harness.

## Current test and validation results

| Check | Exact execution/result | Receipt |
|---|---|---|
| Previously DB-blocked modules | Exact 19 module list from prior report, run first against disposable DB. Exit 0; 64 tests, 64 pass, 0 fail, 0 skip; 20 suites. | `evidence/v4-19-blocked-modules.log` |
| Full repository suite | `npm test` with disposable `DATABASE_URL`/`DIRECT_URL`. Exit 0; 448 tests, 427 pass, 0 fail, 21 skipped; 56 suites. | `evidence/v4-full-suite.log` |
| TypeScript | `node_modules/.bin/tsc --noEmit` — exit 0. | `evidence/v4-tsc.log` |
| Changed helper syntax/lint | `node --check` on both new `.mjs` scripts and `node_modules/.bin/eslint scripts/noro-leads-mcp-server.mjs scripts/noro-master-loop-browser.mjs` — exit 0. | `evidence/v4-eslint.log` (empty on success) |
| Production build | `NORO_AI_NATIVE_LOCAL=1 npm run build`; compilation and full route manifest present. Build log did not retain the command’s shell exit marker, so no exit code is asserted here. | `evidence/v4-build.log` |
| Existing route smoke | Actual built app GET `/`, `/data/billing`, `/api/health`: each returned HTTP 200. No payment flow initiated. | `evidence/v4-route-smoke.log` |
| Real browser and MCP | Authenticated browser, actual N0RO app, actual isolated PostgreSQL, MCP stdio initialize/list/call, app restart/resume. Details below. | `evidence/v4-browser-prepare.json`, `evidence/v4-browser-resume.json`, screenshots and server logs |

### Skips in the full suite

All 21 skipped tests are explicit `NORO_COMMERCE_TEST_DATABASE_URL` opt-in database/scale tests. That separate variable was not set for the full-suite command, so these are **not passes**:

1. TEST-ONLY fallback metadata, detectors, SKU and evidence stay append-only and tenant-scoped
2. TEST-ONLY narrower fallback scope never removes products seen only by Storefront
3. durable append-only observations/events, evidence linkage, replay, complete/partial safety and tenant isolation
4. discovery creates one empty registry entry with raw detection evidence and no fake observations
5. two accounts share public Domain identity while stores and discovery evidence remain isolated
6. atomic persistence, restart, search, tenant boundaries, partial coverage and immutable evidence
7. SYNTHETIC 500-store persisted concurrent observations: no duplicates, isolation, storage and percentiles
8. SYNTHETIC 500 queued stores survive restart and expired worker lease
9. bounded staging retries are idempotent and reject conflicting batch payloads
10. 100, 500, 1000 and 5000 product catalogs publish atomically; incomplete crawls cannot retire products
11. expired lease fences persistence and another tenant has independent ownership
12. single-connection pool remains usable inside the network callback
13. new products reference the prior complete baseline and first observations use separate event type
14. expired RUNNING jobs are reconciled without retrying forever or modifying observations
15. unpriced catalogs publish and search safely; paired units and unavailable prices never create price events
16. 1000 durable jobs across four tenants: zero duplicates/leaks, all processed and median under 500ms
17. durable queue survives new clients; concurrent enqueue and worker claim execute a store once
18. database lock prevents overlapping manual/scheduled observations across independent connections
19. retry/backoff bounded at five attempts; other stores continue; blocked access never retries
20. expired worker lease recovers after restart and stale lease cannot complete recovered work
21. exhausted crashed jobs do not prevent other due stores from being processed

The full-suite log preserves each `# SKIP` marker. The exact previously blocked 19 module filenames remain in the retained prior report; their current execution is the passing 64-test receipt above.

## Browser/API/MCP acceptance matrix

| Acceptance requirement | Status | Exact evidence and limits |
|---|---|---|
| Authenticated access and unauthenticated denial | **PASS** | Fresh supported signup; mission API unauthenticated 401 and authenticated 200. `evidence/v4-browser-prepare.json`. |
| Correct workspace and website Command entry | **PASS** | Existing Intelligence workspace link opened Command/Mission Control; browser receipt/screenshot. |
| ICP create and persisted retrieval | **BLOCKED** | Existing Leads policy returned `trial_required`; no bypass or payment. |
| Mission creation and evidence provenance | **BLOCKED** | Mission created, but no real or fixture evidence was attached; provenance chain not proven. |
| Qualification visible in existing website | **BLOCKED** | No ICP entitlement or source-backed prospect; no qualification fabricated. |
| Approval enforcement/rejection prevents execution | **PASS** | Existing mission plan rejected by owner; actions remained zero. |
| Campaign draft persisted/displayed; sending disabled | **PASS (local campaign only)** | MCP-created N0RO campaign appeared in website/PostgreSQL and survived restart; all actual send tools disabled. This is not a prospect-backed outreach draft. |
| App restart and mission resume | **PASS** | App was stopped/restarted; same session reopened same mission ID in `BLOCKED` state. Browser screenshot and resume JSON. |
| Duplicate mutation request | **PASS** | Retried mission mutation returned 409; no duplicate action. |
| Cross-tenant API and MCP reads/writes | **PASS for campaign path** | Tenant B saw no A campaign; API write and MCP read/write by A’s campaign ID returned 404. Does not prove blocked ICP/prospect paths. |
| MCP initialization, discovery, real calls | **PASS** | Actual stdio MCP client initialized, discovered 16 tools, invoked existing N0RO-backed reads/writes; invalid caller tenant ID rejected. |
| MCP-created website visibility and reverse read | **PASS for campaign path** | MCP campaign displayed in website; MCP analytics read website-created campaign. |
| Missing evidence/provider failure handling | **NOT RUN** | No source provider invoked. Entitlement failure was rendered explicitly, but this does not substitute for source/provider fault injection. |
| Public/billing routes without payment | **PASS (smoke only)** | `/`, `/data/billing`, `/api/health` returned 200; no checkout/payment. |

Screenshots: `evidence/v4-authenticated-mission.png`, `evidence/v4-browser-resume.png`. Receipts are sanitized; session credentials/API keys are not stored in this directory. Browser console reported zero errors in both phases.

## Persistence/capacity limits

- Current-loop proof: actual PostgreSQL-backed campaign survived app process restart; mission resumed from the existing local durable ledger after app restart; database itself stopped, restarted, and reconnected to the same data directory (`evidence/v4-db-reconnect.json`).
- Full-suite and the 19 module run used the disposable PostgreSQL DB; they did not run the 21 opt-in commerce tests.
- Prior reports contain exact production-byte arithmetic checks at 32 MB/512 MB and reduced-limit physical rollover/reload tests. These are **historical prior-loop evidence**, not rerun in this loop. No physical 512 MB filesystem journal was created or validated.
- Historical journal-capacity/browser case is not represented as a current successful 512 MB test.

## Known limitations and next action

- **P1 — entitlement blocks required Leads flow:** obtain/authorize a supported local-only test entitlement that preserves normal authorization and does not create payment state. Re-run ICP create/retrieve/approval, evidence-linked prospect qualification, contact-path explicit unknown states, campaign draft provenance, and browser resume.
- **P1 — one mission end-to-end remains incomplete:** continue from the same supported mission interface after entitlement is available; prove evidence attachment → reasoning/provenance → proposed action → approval/rejection → persistence/restart.
- **P1 — opt-in DB suite:** inspect existing output-write behavior and run the 21 commerce DB tests against the disposable DB with `NORO_COMMERCE_TEST_DATABASE_URL` only after directing generated results to isolated evidence paths. They were skipped, not failed or passed.
- Live-source/provider coverage and real-world lead accuracy are **unverified**. Fixtures, synthetic rows, and mock providers were not presented as real research.
- Real email/outreach remains disabled. MCP tools for sending, booking, budget changes, and top-up remain disabled.
- Build log lacks a retained shell exit marker. The local app launched from the build and route manifest exists, but the report does not fabricate an exit code.
- Existing build warnings remain: deprecated middleware convention and broad dynamic ledger filesystem tracing.
- No CI run is claimed. No commit or push was attempted because Gates 4/5 are not DONE and the worktree contains unrelated changes with ambiguous ownership. Safe CI/deployment behavior and a narrowly scoped commit set have not been reviewed.

**Push result:** not pushed. **Commit SHAs:** none created. **Observed CI status:** not run/unknown.
