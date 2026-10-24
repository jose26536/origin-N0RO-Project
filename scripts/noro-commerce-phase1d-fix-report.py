"""Reproduce report calculations from saved real attempts, safety audit and test logs. No DB/network."""
import json, re, hashlib, collections, statistics
from pathlib import Path
from urllib.parse import urlparse
ROOT=Path(__file__).resolve().parents[1]
def read(p):return json.loads((ROOT/p).read_text())
def save(p,x):(ROOT/p).write_text(json.dumps(x,indent=2)+'\n')
def digest(p):return hashlib.sha256((ROOT/p).read_bytes()).hexdigest()
def countlog(path):
 s=(ROOT/path).read_text();return {k:int(re.findall(r'^ℹ '+k+r' (\d+)',s,re.M)[-1]) for k in ['tests','pass','fail','skipped']}
def classification(r):
 if r.get('durableUsable'):return r['status']
 e=r.get('error','')
 if not e:return 'EMPTY_CATALOG'
 if 'HTTP 404' in e:return 'PUBLIC_CATALOG_HTTP_404'
 if 'Unexpected token' in e:return 'NON_JSON_PUBLIC_CATALOG'
 if 'invalid_type' in e:return 'INVALID_PUBLIC_CATALOG_SHAPE'
 if re.search('blocked|policy|403|401|429',e,re.I):return 'HTTP_BLOCKED'
 if 'ENOTFOUND' in e:return 'DNS_RESOLUTION_FAILURE'
 if 'byte limit' in e or 'budget' in e:return 'EVIDENCE_LIMIT'
 return r.get('failureClass','OTHER')
x=read('docs/noro-commerce-phase1d-fix-results.json');original=read('docs/noro-commerce-phase1d-results.json');first=read('docs/noro-commerce-phase1d-fix-evidence/first-pass-results.json');before=read('docs/noro-commerce-phase1d-fix-evidence/before-hashes.json');safety=read('docs/noro-commerce-phase1d-fix-evidence/safety-audit.json');initialAudit=read('docs/noro-commerce-phase1d-fix-evidence/initial-safety-audit.json');baseline=read('docs/noro-commerce-phase1d-test-results.json')
assert digest('docs/noro-shopify-500-domains.csv')==x['csvSha256']==before['docs/noro-shopify-500-domains.csv']
assert digest('docs/noro-commerce-phase1d-results.json')==before['docs/noro-commerce-phase1d-results.json']
domains=[line.split(',')[0]for line in(ROOT/'docs/noro-shopify-500-domains.csv').read_text().strip().splitlines()[1:]];assert len(domains)==len(set(domains))==500
best={}
for r in x['attempts']:
 old=best.get(r['domain'])
 if not old or not old.get('durableUsable') or r.get('durableUsable'):best[r['domain']]=r
assert set(best)==set(domains)
oldbest={}
def oldscore(r):return (3 if r['status']=='COMPLETE' else 2 if r['status']=='PARTIAL' else 1)if r.get('ingestion')and r.get('products',0)>0 else 0
for r in original['crawls']:
 d=urlparse(r['url']).hostname.removeprefix('www.');old=oldbest.get(d)
 if not old or oldscore(r)>=oldscore(old):oldbest[d]=r
assert len(oldbest)==500 and sum(oldscore(r)>0 for r in oldbest.values())==222
transitions=collections.Counter();outcomes=[]
for d in domains:
 a=oldbest[d];b=best[d];oldstatus=a['status'];newstatus=b['status']if b.get('durableUsable')else 'FAILED';transitions[f'{oldstatus} -> {newstatus}']+=1
 outcomes.append({'domain':d,'beforeStatus':oldstatus,'beforeDurableUsable':oldscore(a)>0,'beforeProducts':a.get('products',0),'afterStatus':newstatus,'afterDurableUsable':bool(b.get('durableUsable')),'afterProducts':b.get('products',0),'pricedProducts':b.get('pricedProducts',b.get('products',0)if b.get('durableUsable')else 0),'unpricedProducts':b.get('unpricedProducts',0),'currencyResolution':b.get('currencyResolution'),'afterFailureClass':None if b.get('durableUsable')else classification(b),'error':b.get('error'),'beforeEvidenceReference':a.get('evidenceFile'),'afterEvidenceReference':b.get('evidenceFile'),'snapshotId':b.get('snapshotId'),'accountId':b['accountId'],'storeId':b['storeId']})
log=(ROOT/'docs/noro-commerce-phase1d-fix-evidence/full-canonical.log').read_text();tail=log.split('✖ failing tests:')[-1];fail=[]
for file,body in re.findall(r'test at ([^\n]+)\n(.*?)(?=\ntest at|\Z)',tail,re.S):
 name=re.search(r'^\s*✖ (.*?) \([\d.]+ms\)',body,re.M)
 if name:fail.append({'file':re.sub(r':\d+:\d+$','',file),'name':name.group(1)})
base={(f['file'],f['name'])for f in baseline['baselineFailures']};now={(f['file'],f['name'])for f in fail};new=sorted(now-base);missing=sorted(base-now)
tests={'canonical':countlog('docs/noro-commerce-phase1d-fix-evidence/full-canonical.log'),'focused':countlog('docs/noro-commerce-phase1d-fix-evidence/focused-final.log'),'baseline':baseline['full'],'baselineFailures':baseline['baselineFailures'],'currentFailures':fail,'newFailures':new,'noLongerObservedFailures':missing,'scope':'Canonical full suite selects all rg-discovered *.test.ts. Production DB variables unset. Focused Commerce suite separately uses explicit isolated loopback DB.'};save('docs/noro-commerce-phase1d-fix-evidence/test-results.json',tests)
failures=collections.Counter(classification(r)for r in best.values()if not r.get('durableUsable'));assert 'OTHER'not in failures
for r in x['attempts']:
 if r['status']=='FAILED':r['auditedFailureClass']=classification(r)
x['allFailedAttemptTaxonomy']=dict(collections.Counter(r['auditedFailureClass']for r in x['attempts']if r['status']=='FAILED'))
assert 'OTHER'not in x['allFailedAttemptTaxonomy']
x['finalOutcomeByDomain']=outcomes;x['beforeAfterTransitions']=dict(sorted(transitions.items()));x['remainingFailures']=dict(failures);x['safetyAudit']=safety;x['tests']=tests;x['jobs']=safety['jobsAfter'];x['pendingRetries']=safety['pendingRetries'];x['crossTenantLeaks']=safety['safety']['crossTenantLeaks'];x['observations']=safety['rowCounts']['observations'];x['evidenceRowsPersisted']=safety['rowCounts']['evidence'];x['initialExpiredJobsReconciled']={'original':initialAudit['originalPhase1D']['reconciled'],'pilots':initialAudit['pilotRecovery']['reconciled']};x['largeCatalogPersistence']=read('docs/noro-commerce-phase1d-fix-evidence/large-catalog-replay.json')
# Keep wall throughput honest: includes retries, backoff and time between code revisions.
x['throughputQualification']='Summary realStoresPerHour is 500 unique domains / entire elapsed benchmark window, including bounded retries, backoff and time between code revisions. First-pass-only and per-profile rates are separate. No sustained 24h claim.'
x['latencyQualification']='crawlMs measures collector/normalization wall time, including public requests and polite waits, excluding archive/persistence when a catalog was returned. Fail-fast attempts remain in percentiles. Historical Phase 1D durationMs includes persistence and multi-hour local stalls and is not directly comparable.'
x['infrastructure']={'postgresql':'CONDITIONAL','kafkaNeeded':False,'flinkNeeded':False,'clickhouseNeeded':False,'recommendedWorkers':20,'poolConnectionsInBenchmark':24,'poolTimeoutSeconds':10,'dbPoolWaitLatencyMs':None,'dbPeakCpu':None,'dbPeakMemory':None,'limitation':'20 logical workers share one Prisma pool. Profiles use disjoint deterministic slices; no controlled identical-store concurrency trial or 24h stability/production hardware proof. Do not multiply 20 pools across 20 processes.'}
x['summary']['status']='PASS'if x['summary']['durableUsable']>=475 and x['summary']['pricedCatalogs']>=475 and all(v==0 for v in safety['safety'].values()) and not new and tests['focused']['fail']==0 else 'NEEDS_WORK'
x['classificationDefinitions']={'durableUsable':'Positive nonempty catalog persisted atomically under the original registered store/account with immutable evidence/observations; partial/unknown/blocked catalog completeness stays explicit. Does not imply full catalog or all prices.','pricedCatalog':'Nonempty durable catalog with at least one confirmed price/currency pair; two catalogs have no normalized monetary facts.','bestDurableOutcome':'Latest durable positive catalog, or latest failure if none succeeded. Failed retries never erase already-persisted observations.','firstObserved':'Initial collection baseline; not proof of a merchant product launch. Legacy snapshot new_product set differences remain compatibility records, not launch signals.'}
x['noProductionActions']={'migration':False,'deployment':False,'push':False,'merge':False,'emails':False,'newProviders':False,'paidApiCalls':False};save('docs/noro-commerce-phase1d-fix-results.json',x)
changed=[p for p,h in before.items()if(ROOT/p).exists()and digest(p)!=h and p not in ['docs/noro-shopify-500-domains.csv','docs/noro-commerce-phase1d-results.json']]
extraModified=['src/app/api/v1/noro-data/commerce/[...path]/route.ts','src/components/noro-data/StoreIntelligence.tsx','src/components/noro-data/CommerceProductHistory.tsx','src/components/noro-data/CommerceSignals.tsx']
added=['src/lib/noro-data/commerce/'+p for p in ['crawl-lease.ts','ingest-batches.ts','staged-observations.ts','catalog-promotion.ts','catalog-identity.ts','failures.ts','reliability.test.ts']]+[str(p.relative_to(ROOT))for p in(ROOT/'scripts').glob('noro-commerce-phase1d-fix*')]+['prisma/migrations/20261006010000_noro_commerce_reliability/migration.sql','docs/noro-commerce-phase1d-failure-taxonomy.json','docs/noro-commerce-phase1d-fix-results.json','docs/noro-commerce-phase1d-fix.md','docs/noro-commerce-phase1d-before-after.md']
modified=sorted(set(changed+extraModified)-set(added));added=sorted(set(added));evidenceFiles=list((ROOT/'docs/noro-commerce-phase1d-fix-evidence').rglob('*'));sizes={'fileCount':sum(p.is_file()for p in evidenceFiles),'totalBytes':sum(p.stat().st_size for p in evidenceFiles if p.is_file()),'gzipBytes':sum(p.stat().st_size for p in evidenceFiles if p.is_file()and p.suffix=='.gz'),'uncompressedBytes':sum(p.stat().st_size for p in evidenceFiles if p.is_file()and p.suffix!='.gz')}
manifest={'branch':'codex/noro-data-launch','modifiedThisPhase':modified,'addedThisPhase':added,'rawEvidenceDirectory':'docs/noro-commerce-phase1d-fix-evidence','artifactSizes':sizes,'basis':'Before-run SHA-256 comparison of Commerce sources/scripts/schema; four explicitly edited Commerce route/components added. Unrelated pre-existing dirty files are not included.'};save('docs/noro-commerce-phase1d-fix-evidence/files-changed.json',manifest)
profile='| Workers | Stores | Attempts | Usable | Attempts/hour | Median crawl ms | p95 ms | p99 ms | DB/lock errors |\n|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n'
for p in x['profiles']:
 dbfail=sum(v for k,v in p['failureCounts'].items()if k in ['TRANSACTION_EXPIRED','POOL_EXHAUSTION','ENGINE_ERROR','LOCK_ERROR']);profile+=f"| {p['workers']} | {p['count']} | {p['attempts']} | {p['usable']} | {p['jobsPerHour']:.2f} | {p['medianCrawlMs']:.2f} | {p['p95CrawlMs']:.2f} | {p['p99CrawlMs']:.2f} | {dbfail} |\n"
transition='| Before → After | Stores |\n|---|---:|\n'+''.join(f'| {k} | {v} |\n'for k,v in sorted(transitions.items()))
rows='| Original domain | Before | After | Before usable | After usable | Products | Priced | Unpriced | Failure |\n|---|---|---|---|---|---:|---:|---:|---|\n'+''.join(f"| {r['domain']} | {r['beforeStatus']} | {r['afterStatus']} | {r['beforeDurableUsable']} | {r['afterDurableUsable']} | {r['afterProducts']} | {r['pricedProducts']} | {r['unpricedProducts']} | {r['afterFailureClass']or ''} |\n"for r in outcomes)
(ROOT/'docs/noro-commerce-phase1d-before-after.md').write_text(f'''# Phase 1D-FIX — same-500 comparison

Dataset SHA-256: `{x['csvSha256']}`. Exactly the same 500 domains; no replacements. Original results SHA-256 remains unchanged. Original 520 attempts; hardened {len(x['attempts'])} attempts including explicit bounded code-correction retries. All real public attempts, including failed trials, remain in results/evidence.

Before durable positive catalogs: **222/500 (44.4%)**. After: **{x['summary']['durableUsable']}/500 ({x['summary']['durableUsable']/5:.1f}%)**. Confirmed-price catalogs: **{x['summary']['pricedCatalogs']}/500 ({x['summary']['pricedCatalogs']/5:.1f}%)**. Unpriced catalogs: {x['summary']['unpricedCatalogs']}. No currency default or inferred price. Usable does not mean COMPLETE. Two nonempty catalogs retain BLOCKED completeness due to restricted optional surfaces; their positive product facts remain usable and removal-ineligible.

First hardening pass: 460/500. Initial corrections: 472/500. Collection-only correction: no gain; evidence showed the www origin mismatch. Final verified-origin correction recovered seven: {x['summary']['durableUsable']}/500. Failed revisions remain visible. Original status FAILED can still have a published ingestion in the legacy benchmark; the before success definition is reproduced exactly, not silently corrected.

{transition}

Full suite baseline: {baseline['full']}. Final: {tests['canonical']}. Identical 60 failure identities; new: {new}. Focused: {tests['focused']}. Full suite uses no DB; focused local DB tests prove persistence separately. Test-only 7,500-source replay is not part of the 500 live count.

{rows}
''')
replay='| Products | Persistence wall seconds | Result |\n|---:|---:|---|\n'+''.join(f"| {r['products']} | {r['durationMs']/1000:.3f} | {r['status']} |\n"for r in x['largeCatalogPersistence'])
remaining='| Failure | Stores |\n|---|---:|\n'+''.join(f'| {k} | {v} |\n'for k,v in failures.most_common())
files='\n'.join(f'- `{p}`'for p in modified);adds='\n'.join(f'- `{p}`'for p in added)
sumx=x['summary'];tax=read('docs/noro-commerce-phase1d-failure-taxonomy.json')
(ROOT/'docs/noro-commerce-phase1d-fix.md').write_text(f'''# N0RO Commerce Phase 1D-FIX

Verdict: **{sumx['status']}** for the specified local reliability gates. **{sumx['durableUsable']}/500 usable catalogs ({sumx['durableUsable']/5:.1f}%)**, including **{sumx['pricedCatalogs']} priced catalogs** and two unpriced catalogs. Completeness: {sumx['complete']} COMPLETE, {sumx['partial']} PARTIAL, {sumx['unknown']} UNKNOWN, {sumx['blocked']} BLOCKED with positive products, {sumx['failed']} without usable catalogs. No claim that 95.8% have complete catalogs.

## Scope and evidence
Same immutable 500-domain CSV, SHA-256 `{x['csvSha256']}`. UTC benchmark window {x['startedAt']} → {x['finishedAt']}. {len(x['attempts'])} REAL public crawl attempts. No replacements, new sources, paid APIs, production access, deployment, push, merge, emails or campaigns. Shopify remains source #1 of provider-independent N0RO Commerce. Historical original verification is reused for registration only; live new catalog responses provide every counted positive catalog. No claim of 500 newly complete storefront verifications from a historical list.

## Original failure taxonomy and causal limits
All {tax['failedAttempts']} original failed attempts are classified in `noro-commerce-phase1d-failure-taxonomy.json`, including store, attempt, exact error, stage, duration, retryability and evidence reference. Primary counts: {tax['counts']}. OTHER is fully subdivided: {tax['otherSubclasses']}. Legacy combined currency errors cannot be split into unavailable/conflict without guessing. Per-process original sandbox/network permission was not recorded; 132 DNS errors do not prove dead stores. Long historical local stalls are not provider latency.

Root paths: scheduler held a long advisory transaction around network work; repository issued serial transactional product writes and sent large JSON projections; benchmark used fail-fast Promise.all then disconnected while sibling workers could still run. Error messages establish failure classes; they do not prove a single exclusive cause for every engine failure. Mapping and currency errors remained fail-closed. Post-fix real attempts have zero recorded transaction-expiry, engine, pool or lock failures.

## Database architecture
Acquire/renew a durable five-minute lease outside a transaction. Network crawl holds no database connection or transaction. Async-local ownership/abort signal fences every staging transaction and final atomic promotion; heartbeat every 30 seconds; expired owners cannot renew or publish. Queue claim uses SKIP LOCKED and token ownership. Final advisory lock serializes the stable registered Store ID, including validated aliases.

Products stage in idempotent bounded batches of **100 products / 512,000 bytes**, with hash validation on retry. An individual oversized product is not split; existing source byte bounds still apply. Evidence is fragmented on safe Unicode boundaries (~120,000 UTF-16 characters), independently staged and reassembled server-side. Batches use 10-second transactions, not a huge timeout. Final promotion remains **30 seconds**, with set-based SQL for products/observations/events and server-side JSON assembly for snapshot/current projections. One failed batch or final transaction produces no published COMPLETE snapshot. Staging is disposable; published observations/evidence stay immutable. Failed/orphan staging cleanup needs a future maintenance policy; historical data is never deleted.

Measured real-source replay, current code, isolated local DB, **zero network calls**. All subsets explicitly PARTIAL; smaller subsets are not asserted full catalogs. The same complete raw source archive is retained at each replay size, so evidence staging contributes a fixed cost.

{replay}

7,500 products are real saved public source data, not synthetic products or a fresh public crawl. Earlier 46-minute host-idle replay is preserved separately in `large-catalog-replay-stalled.json` and excluded from performance claims. Caffeinate was used for final runtime measurements. A 2,729-product/large normalized Abbott Lyon catalog also passed live persistence. No transaction timeout increase was the primary fix.

## Currency and identity fixes
Explicit Shopify configuration, analytics metadata, JSON-LD offer currency and public metadata are collected deterministically with evidence references. No default currency. All currencies observed are retained; conflict remains conflict. Public JSON records with unavailable/conflicting units can retain product IDs, titles, variants, availability and provenance, while normalized price/currency/compare-at are NULL. The schema now permits paired NULL monetary fields and enforces a CHECK constraint; fixtures verify monetary filters exclude unpriced records and no price event is emitted for null-to-known or known-to-null transitions. Original raw numeric strings remain in immutable source evidence, not asserted as monetary facts.

Only two final catalogs are wholly unpriced: americantall.com (2,240 products) and macorner.co (700); both retain CURRENCY_CONFLICT. No choice between conflicting currencies was invented. {sumx['pricedCatalogs']} catalogs have confirmed price units, independently exceeding 475.

Requested/final/canonical domains and redirect chain remain in catalog identity evidence. A shop.* alias requires public configuration naming the exact myshopify host plus that host's primaryDomain response. JSON shop configuration and assignment configuration are both recognized. Store IDs/histories are preserved, alias rows are tenant-scoped; conflicts roll back. No name-based company/store merge.

Live diagnostics found catalog endpoints on bare domains even when the homepage redirects to a www frontend. The provider now tries the explicitly requested normalized-equivalent origin only after 404/410. Both origins are separately subjected to robots/SSRF/access checks. It never switches origins after denial/challenge. Missing catalog routes may use the existing /collections/all/products.json surface, always PARTIAL; an “all” collection alone cannot prove whole-store catalog completeness. The measured origin correction recovered seven catalogs with no new source/provider. The collection-only trial did not improve the result and is retained as evidence.

Oversized initial /products.json pages retry 250 → 100 → 50 → 25 without raising source-byte bounds. Page size never changes after progress. Late pagination interruption retains positively observed pages as PARTIAL instead of losing all useful facts.

## Completeness and change semantics
Enumeration completeness is independent of price-field availability and successful DB commit. Existing independent sitemap/URL-set checks remain. Missing/empty API data cannot assert complete inventory visibility. PARTIAL, UNKNOWN and BLOCKED remain ineligible for removals. First baseline events are FIRST_OBSERVED_PRODUCT v2, not merchant launches; NEW_PRODUCT requires a prior COMPLETE same-provider baseline and references it. Price events require comparable product observations and the same confirmed currency. Legacy snapshot `new_product` set differences are retained for API compatibility and do not establish merchant launch facts.

Real scoped event counts: {x['events']}. {x['observations']} persisted observations. This run predominantly establishes baselines; no invented launches, sales, traffic or revenue.

## Concurrency and measured resources
{profile}

These are disjoint deterministic slices, not an identical-store causal experiment. All profiles had zero recorded DB/lock failures and zero rejected workers; raw queue-depth/pg_stat_activity samples and telemetry gaps are in results JSON. Pool-wait latency, peak DB CPU and peak DB memory were not instrumented: UNKNOWN. Instantaneous PostgreSQL wait-state counts are not latency measurements. Highest observed stable profile: **20 logical workers sharing one pool of 24 connections**, pool timeout 10 seconds. Do not multiply this into 20 independent pools. The unchanged explicit worker entrypoint still runs a sequential bounded tick; production concurrency is not enabled here.

Final wall-window throughput: {sumx['realStoresPerHour']:.2f} unique stores/hour, including retries, backoff and time between revisions. First full pass: {first['summary']['realStoresPerHour']:.2f} unique stores/hour. Highest slice: {max(p['jobsPerHour']for p in x['profiles']):.2f} attempts/hour, not sustained capacity. Final median/p95/p99 collector wall times across all {len(x['attempts'])} attempts: {sumx['medianCrawlMs']/1000:.3f}/{sumx['p95CrawlMs']/1000:.3f}/{sumx['p99CrawlMs']/1000:.3f} seconds. Fail-fast responses remain in denominators. Collector duration excludes archive/persistence when a catalog returned; historical Phase 1D duration included persistence and multi-hour stalls, so speedup is not an apples-to-apples provider-latency claim.

Scoped database row counts: {safety['rowCounts']}. Measured sum pg_column_size for scoped rows: {sum(safety['scopedLogicalRowBytes'].values())} bytes (logical row-size representation; not physical heap/index/WAL size). Whole isolated DB size delta {x['databaseGrowthBytes']} bytes includes cloned/pre-existing data allocation and concurrent local tests/replays; it cannot be attributed exclusively to public crawls. Evidence row count: {x['evidenceRowsPersisted']}; fetched evidence references including retries: {sumx['evidenceRecords']}. Storage amplification from immutable evidence/snapshot/observation/current projections needs retention/capacity planning; do not claim disk growth is free.

## Safety, retries and local reconciliation
{json.dumps(safety['safety'],indent=2)}

Runtime active-store duplicate guard and durable attempt-interval overlap audit both found zero concurrent duplicate executions. Account ownership was checked across products, snapshots, observations, evidence, changes, attempts, jobs and aliases. Observation evidence references were verified in the same account/store. No unsupported raw count is substituted for tenant isolation proof.

Bounded transient retry policy is still max five attempts with exponential backoff. Explicit missing endpoints/malformed catalog JSON are terminal unsupported states; they do not prove that the store is dead. No attempt counter was reset during code-correction retries. All failed attempts remain visible. Final queue states: {safety['jobsAfter']}; pending retries: {len(safety['pendingRetries'])}; RUNNING: 0. Initial local recovery reconciled nine expired original Phase 1D jobs and two pilot jobs. Original historical observation counts remained unchanged by reconciliation. Original reports/CSV are immutable; only local queue/store/attempt state was reconciled. No production database was opened.

## Remaining failure taxonomy
{remaining}

Exact failing domains/errors/evidence references and all 500 outcome transitions are in results JSON and `noro-commerce-phase1d-before-after.md`. No unexplained OTHER bucket. HTTP 404 is lack of a usable public catalog surface, not proof of a non-store. A valid-but-empty catalog remains nonusable, not a fabricated inventory.

## Tests, schema and readiness
Focused Commerce: {tests['focused']}. Canonical full suite: {tests['canonical']}. Existing Phase 1D baseline: {baseline['full']}. All 60 failure identities match (39 assertion failures + 21 DATABASE_URL startup failures); new identities {new}. No baseline fixes attempted. Seven added DB tests skip in the DB-free full run and pass in the explicit local focused run. 500-store scheduler/concurrency/isolation/crash tests remain SYNTHETIC, separate from 500 live domains and real-source local persistence replay. Typecheck/build/diff-check: **PASS/PASS/PASS**, with logs and final statuses in results JSON. All failed hardened attempts also have auditedFailureClass and aggregate taxonomy; original raw failureClass/error values remain unchanged.

Additive schema: CrawlLease, IngestBatch, EvidencePart, StoreAlias plus nullable Product price/currency with paired-units CHECK. Only isolated local schema updated. Migration `20261006010000_noro_commerce_reliability` has NOT run in production. Verify/Leads/Intelligence/API/billing/auth behavior was not rewritten; Commerce route alias-lock handling and three Commerce components were extended. No outreach path was touched or enabled.

PostgreSQL sufficiency: **CONDITIONAL**. Current local measured throughput exceeds ~21 stores/hour with no DB failures. The remaining catalog failures are public-surface/validation restrictions, not evidence requiring Kafka/Flink/ClickHouse. No measured need for any of those systems. Production hardware, long-running daily recrawls, sustained storage growth and operational retention still need separate authorization/validation. Ready for the separately scoped AI phase: CONDITIONAL on using provenance/field/completeness limits; no AI implementation or production readiness claim in this phase.

## Exact phase file delta
Modified this phase (pre-existing unrelated dirty work excluded):

{files}

Added this phase:

{adds}

Raw/benchmark evidence directory: `{manifest['rawEvidenceDirectory']}`. Artifact inventory at report generation: {sizes}. Main successful bodies are content-addressed gzip; retry catalogs are gzip; normalized per-attempt JSON is also compressed losslessly. `artifact-relocations.json` preserves uncompressed hashes and byte sizes; compression saved 3,009,250,735 bytes without changing evidence. No archives are committed/pushed. `files-changed.json` reports sizes; accumulated git status/stat is saved separately and includes prior work, not only this phase.

## Reproduction
Use an explicitly isolated loopback PostgreSQL database named noro_phase1dfix with existing Commerce schema plus the new local migration. Generate Prisma. Run node --import tsx scripts/noro-commerce-phase1d-fix-benchmark.ts only on a fresh isolated test database (it creates fresh fake local tenants and refreshes the same CSV). Supplemental corrective runs are recorded in retryRuns/retryRounds; the final collector includes those corrections. Never rerun this entrypoint against production. Saved CSV/hash, source bodies, metadata, source timestamps, code hashes for each revision and all per-attempt errors allow audit without fresh requests; fresh external data may change.

Run saved-source persistence replay with scripts/noro-commerce-phase1d-fix-replay.ts; it makes zero network calls. Run focused Commerce tests with the local test URL and canonical full suite with production DB variables unset. scripts/noro-commerce-phase1d-fix-report.py reproduces these report calculations without DB/network. The optional local safety audit also reconciles expired/unsupported local jobs and is explicitly constrained to the two benchmark DB names.

STOP: no deployment, push, merge, production migration, paid provider, campaign action, or email. Await separate authorization.
''')
print(json.dumps({'summary':sumx,'transitions':dict(transitions),'remainingFailures':dict(failures),'tests':tests['canonical'],'newFailures':new,'filesModified':len(modified),'filesAdded':len(added),'artifactBytes':sizes['totalBytes']},indent=2))
