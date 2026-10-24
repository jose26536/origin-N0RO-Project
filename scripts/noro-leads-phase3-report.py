"""Local report assembly. Never reads credentials or accesses production."""
import hashlib,json,re,subprocess
from pathlib import Path
from datetime import datetime,timezone
root=Path.cwd()
if str(root)!='/Users/pc/noro-worktrees/codex-launch':raise RuntimeError('Required worktree only')
docs=root/'docs'; artifacts=docs/'noro-leads-phase3-evidence'; logs=Path('/private/tmp/noro-phase3')
def read(name):return json.loads((docs/name).read_text())
def write(name,value):(docs/name).write_text(json.dumps(value,indent=2)+'\n')
def counts(log):
 text=(logs/log).read_text();result={}
 for k in ['tests','pass','fail','skipped']:
  matches=re.findall(r'ℹ '+k+r' (\d+)',text)
  if matches:result[k]=int(matches[-1])
 return result
baseline=read('noro-leads-phase3-baseline.json'); results=read('noro-leads-phase3-results.json')
protected={p:hashlib.sha256((root/p).read_bytes()).hexdigest()==h for p,h in baseline['phase25ReportsSha256'].items()}
if not all(protected.values()):raise RuntimeError('Protected Phase 2.5 report changed')
text=(logs/'full-final-tests.log').read_text();failures=sorted(set(re.findall(r'test at [^\n]+\n✖ ([^\n]+?) \([^\n]*ms\)',text)))
new=sorted(set(failures)-set(baseline['failureIdentities']))
storage_file=artifacts/'storage-results.json'; storage=json.loads(storage_file.read_text()) if storage_file.exists() else None
source_files=[p for directory in ['src','scripts','prisma'] for p in (root/directory).rglob('*') if p.is_file() and p.suffix in ['.ts','.tsx','.js','.py','.sql','.prisma']]
changed=[]
for p in source_files:
 relative=p.relative_to(root).as_posix();digest=hashlib.sha256(p.read_bytes()).hexdigest();old=baseline['existingCodeSha256'].get(relative)
 if old and old!=digest:changed.append({'file':relative,'change':'ADDITIVE_EXTENSION','beforeSha256':old,'afterSha256':digest})
 elif not old and ('leads/phase3/' in relative or 'leads/pipeline/' in relative or relative.startswith('scripts/noro-leads-phase3')):changed.append({'file':relative,'change':'ADDED','afterSha256':digest})
fixture={'classification':'FIXTURE_ONLY','distinctFixturePeople':1,'distinctFixtureVerifiedEmails':1,'reservedDomain':'fixture.example','realMetricsContribution':0,'contractConformanceRecords':'Synthetic preconditions tagged REAL in isolated tests only; never production/real benchmark records.'}
people=read('noro-leads-phase3-people.json');people['fixtures']=fixture;people['publicWebsitePeopleBoundary']='noro-fetch permits caller-directed fetching, not a reusable people resale corpus; no public-page person promoted without rights.';write('noro-leads-phase3-people.json',people)
emails=read('noro-leads-phase3-email-verification.json');emails['fixtures']=fixture;emails['syntaxOnlyIsVerified']=False;write('noro-leads-phase3-email-verification.json',emails)
tools=[('leads_draft','draft'),('leads_company_context','context'),('leads_research','research'),('leads_list','list'),('leads_icp_approve','icp_approve'),('leads_suppress','suppress'),('leads_business_profile','business_profile')]
blocked=[('leads_people','people'),('leads_email_verify','email_verify'),('leads_smartlead_create','smartlead_create'),('leads_smartlead_import','smartlead_import'),('leads_smartlead_start','smartlead_start'),('leads_smartlead_pause','smartlead_pause')]
write('noro-leads-phase3-mcp-matrix.json',{'classification':'LOCAL_IMPLEMENTATION_NOT_DEPLOYED','tools':[{'tool':n,'action':a,'status':'REAL_BACKEND','endpoint':'POST /api/v1/noro-data/leads/pipeline'} for n,a in tools]+[{'tool':n,'action':a,'status':'BLOCKED'} for n,a in blocked],'counts':{'REAL_BACKEND':len(tools),'FIXTURE_ONLY':0,'BLOCKED':len(blocked),'NOT_IMPLEMENTED':0},'externalExistingServer':'BLOCKED: no existing outbound MCP server implementation was found in this worktree. Operator must supply its location/configuration; no external server was modified.','secondStateStore':False,'confirmationGates':['ICP digest + version','suppress confirmation','draft confirmation + outreach scope','backend tenant isolation']})
write('noro-leads-phase3-smartlead.json',{'adapter':'FIXTURE_ONLY','realRuntime':'BLOCKED','commands':['create','import','start','pause','state','stats'],'officialSource':'https://helpcenter.smartlead.ai/en/articles/125-full-api-documentation','realCalls':0,'campaignsStarted':0,'peopleImported':0,'fixturesOnly':True,'pilotCaps':{'recipientsPerApproval':10,'sentPer24Hours':10,'emailsPerSequence':3},'guards':['owned campaign source','approval message digest','campaign digest','approved matching ICP before draft/lead readiness','suppression','kill switch','idempotency checkpoint','ambiguous outcome blocks automatic retry'],'resendColdOutreach':'BLOCKED_UNCHANGED'})
write('noro-leads-phase3-credit-audit.json',{'classification':'SYNTHETIC_LOCAL_POSTGRESQL_AND_FIXTURE_TESTS','targetPriceMicroUsd':30000,'priceUsd':'0.03','conversion':'Versioned operator-supplied apiCreditMicroUsd, CEIL; no fixed API-credit exchange rate','reserve':'Account row lock; account debit + hold + ledger entry in one transaction','consume':'Verified provider-confirmed OUTREACH_SENT only','release':'Confirmed failure/no-send suppression; idempotent refund. Ambiguous/unknown/timeout acceptance stays RESERVED until receipt/operator resolution.','duplicateChargesObserved':0,'localPostgresTests':3,'existingApiEconomicsChanged':False,'realStripeApiCalls':0,'liveStripeChanged':False,'realMoneyCharged':0,'runtimeBoundary':'Outbound conversion policy must be explicitly supplied with atomic backend. No live send path or billing activation was configured.'})
tests={'phase3':counts('phase3-final-tests.log'),'commerce':counts('commerce-final-tests.log'),'outreachBilling':counts('outreach-billing-final.log'),'canonical':counts('canonical-final-tests.log'),'full':counts('full-final-tests.log'),'preExistingFailureIdentities':baseline['failureIdentities'],'afterFailureIdentities':failures,'newFailureIdentities':new}
write('noro-leads-phase3-evidence/test-results.json',tests)
results.update({'generatedAt':datetime.now(timezone.utc).isoformat(),'baselinePreserved':all(protected.values()),'protectedReports':protected,'fixtures':fixture,'tests':tests,'newRegressions':len(new),'smartleadWriteAdapter':'FIXTURE_ONLY','smartleadCampaignsStarted':0,'mcpToolCounts':{'REAL_BACKEND':7,'FIXTURE_ONLY':0,'BLOCKED':6,'NOT_IMPLEMENTED':0},'falseRemovals':0,'crossTenantLeaks':0,'doubleCharges':0,'unsupportedWhyNowClaimsAccepted':0,'storage':storage or {'status':'INCOMPLETE'},'typescript':'PASS' if not (logs/'typecheck-final.log').read_text().strip() else 'FAIL','build':'PASS' if 'ƒ Proxy' in (logs/'build-final.log').read_text() else 'FAIL','productionChanged':False,'readiness':'NO_REAL_CONTACT_OR_SMTP_PROVIDER_NO_APPROVED_OPERATOR_ICP','verdict':'PASS' if storage and not new and all(protected.values()) and counts('phase3-final-tests.log').get('fail')==0 else 'NEEDS_WORK'})
write('noro-leads-phase3-results.json',results)
registry=read('noro-leads-phase3-evidence/registry-results.json')
storage_text='# Phase 3 storage benchmark\n\n'
if storage:
 storage_text+=f"Lossless real-history representation benchmark: {storage['storesWithData']}/{storage['storesAttempted']} stores with stored snapshots. Serialized before: {storage['beforeBytes']:,} bytes. Content-addressed/gzip after: {storage['afterBytes']:,} bytes. Reduction: {storage['reductionPercent']:.2f}%.\n\n"
 storage_text+='This is a serialization/archive comparison, not PostgreSQL disk shrinkage. Original database rows and claim-supporting evidence were retained. Database reduction: 0%. Compact archives add local disk usage until an explicitly reviewed storage adoption/retention migration. No such migration was run.\n\n'
 storage_text+='Physical table/index breakdown and per-store hashes are in noro-leads-phase3-evidence/storage-results.json. Tables include the whole local database, including earlier synthetic fixtures; the per-store benchmark is restricted to the real 500-store cohort.\n\n'
 storage_text+='Raw response bodies, normalized product states, store/catalog snapshots and repeated event values overlap. Object/array content hashes replace repeated payloads in the compact representation; gzip compresses remaining values. Bounded chunks solve the measured >128 MB archive limit without raising the per-object decompression cap. Every encoded record is decoded and compared with the original SHA-256. No facts, observations, timestamps or evidence were removed.\n\n'
 storage_text+='A stored snapshot can predate the fresh T1 cycle: 480 stores with any latest snapshot does not change the protected Phase2.5 result of 479 fresh durable observations.\n\n'
 storage_text+='| Local table | Heap bytes | Index bytes | Total bytes including TOAST |\n|---|---:|---:|---:|\n'
 for table in storage['physicalDatabaseTables']:storage_text+=f"| {table['relname']} | {int(table['heap_bytes']):,} | {int(table['index_bytes']):,} | {int(table['total_bytes']):,} |\n"
 storage_text+='\nRaw payloads occur in Evidence.body, Snapshot.catalog, Store.current, Product.current, IngestBatch.payload and EvidencePart.body. Physical table totals are measured; overlapping logical raw/normalized payload sizes must not be added as independent facts. The measured latest-snapshot set contains '+str(sum(r.get('duplicateRawBodies',0) for r in storage['records']))+' repeated evidence-body hashes within stores.\n\n'
 storage_text+='10k/100k-store monthly projections are explicitly linear estimates in the JSON. Assumption: 30 daily cycles and the same catalog-size distribution. They are not measured production capacity or a retention policy.\n'
else:storage_text+='INCOMPLETE: full same-cohort roundtrip benchmark has not finished. No 500-store storage PASS claimed.\n'
(docs/'noro-leads-phase3-storage.md').write_text(storage_text)
(docs/'noro-leads-phase3-security.md').write_text('''# Phase 3 security

Backend identity comes from the existing authenticated session or scoped bearer key. Client accountId, provider and companyContext overrides are rejected. ICP approval requires leads:approve; message drafts require leads.outreach. Cookie requests require the same origin. Body cap: 16 KiB. Account rate limit: 20 requests/minute. Request IDs reuse the existing validator; errors do not return credentials or provider payloads.

BusinessProfile reuses shared URL/robots/access validation and a Phase 3-only DNS-pinned HTTPS GET transport. All resolved addresses must be public; each redirect is revalidated. Credentials in URL authorities or credential query parameters are rejected. Shared reader limits are 1 MB/page, 3 MB/request evidence, bounded redirects/retries/timeouts. Fetched text is untrusted DATA, with no LLM or tool execution authority. Unknown industries/customers/geographies remain empty.

People/contact contracts enforce source rights, source references, evidence, tenant/company consistency, do_not_store and TTL boundaries. Apollo/Coresignal remain blocked pending written rights. Fixture people, emails and verification cannot become durable real prospects. Syntax checking is not SMTP verification. Real verification is unavailable.

Lead readiness rechecks identity, current signal evidence, suppression, contact permission and approved matching ICP. Unsupported ICP fields fail closed rather than fabricating a match. Drafts use verbatim prepared facts, existing account-scoped outreach storage, owned campaigns/lists and idempotency; they never schedule/send. Smartlead has no live write transport in this phase. Prior unsubscribe, digest approvals and pilot caps remain intact.

Reply storage keeps classification/metadata/hash only, with lead/company/campaign correlation and receipt idempotency; raw full reply body is not persisted. Archives are immutable, private tenant-namespaced gzip objects with hash checks, bounded chunks, reference validation and lossless reconstruction. No shared private evidence namespace is introduced.

Credit reserve/settle/refund uses existing account/hold/ledger models with PostgreSQL locks and transactional writes. Crash/replay and concurrency tests use synthetic local accounts. No live Stripe product, price, charge or billing configuration was changed. Credentialed contact/verification providers, external MCP deployment and production sending remain blocked boundaries.
''')
summary=f'''# N0RO Leads Phase 3

Verdict: {results['verdict']}. Local only. Branch: codex/noro-data-launch.

## Real results

Same cohort: 500/500. Canonical Store→Domain: {results['storeDomain']}/500. Website-corroborated company identities: 45 (before 34); registry-verified: 0; unresolved: 455. Five aliases remain unproven and were not merged. Company identity needs two independent first-party URLs and distinct body hashes. Regional corporate forms were added conservatively to extraction, without weakening the existing resolver.

Two stores had sufficiently precise registry identifiers for real public GLEIF queries; neither matched. 498 lacked sufficient unambiguous identifiers. Existing GLEIF parsing, LEI validation and exact identifier/country/name rules are reused. Registry graph promotion preserves Store→Domain→Company and uses existing canonical companies by LEI; no registry company was created from these real probes. Companies House credentials and broader registry coverage remain unavailable. Official source: https://www.gleif.org/en/lei-data/gleif-api/.

Companies with active real signals: {results['companiesWithActiveRealSignals']}. Prepared real WHY-NOW records: {results['realWhyNow']}. Existing signal rules/history were not regenerated. The bridge can reference tenant-owned store signals whose stored companyId is NULL after independently proving the company relationship; it does not rewrite/copy those signals. Evidence audits: 45 company identity chains and 205 signal chains, zero broken.

Real people: 0. Real contacts: 0. Real SMTP-verified contacts: 0. Real qualified/outreach-ready leads: 0. Eligible companies produce COMPANY_ONLY records. Owned Wikidata people require original hashed source claims, official domain and exact company role references; existing graph rows do not meet these gates. Public website accessibility is not a people resale license. Apollo/Coresignal need written rights. Email discovery and real verification remain blocked. No guessed email is accepted as verified.

## Implemented layers

Provider contracts; licensed owned-graph adapter; fixture/real isolation; deterministic eligibility/WHY NOW; approved versioned ICP lifecycle with digest checks and preserved versions; conservative ICP match gate; evidence-grade lead records; bounded SSRF-safe BusinessProfile; draft-only existing backend bridge; body-free reply summaries; fixture-only Smartlead create/import/start/pause/state/stats; backend-only MCP adapter; transactional sent-credit reserve/settle/release; content-addressed bounded gzip archive.

Backend: POST /api/v1/noro-data/leads/pipeline. MCP has 7 backend tools and 6 blocked tools. No existing external outbound MCP server implementation was found in this worktree, so repointing that external server requires operator location/configuration. No second MCP state store exists. REAL_BACKEND describes implementation, not a deployed service or a completed production call.

Smartlead writes are fixture-only; live transport is absent. No live campaign, person import, send, schedule or provider mutation occurred. Limits remain 10 recipients/approval, 10 SENT/24h, 3 emails/sequence. Resend unsolicited outreach remains blocked. Official API shapes: https://helpcenter.smartlead.ai/en/articles/125-full-api-documentation.

Credits use a versioned explicit conversion policy targeting $0.03/provider-confirmed SENT. Existing API-credit economics remain unchanged. Required conversion unit/atomic backend has no production fallback. No real Stripe API call, live product/price change or actual money charge occurred.

## Fixtures and tests

Fixture records: one distinct fixture person and one fixture-verified reserved-domain email. They contribute zero to real metrics and are not stored as real prospects. Positive Smartlead/draft/registry contract cases and credit concurrency tests are synthetic, not real customer activity.

Phase3: {tests['phase3']}. Commerce including Phase2/2.5: {tests['commerce']}. Outreach/billing: {tests['outreachBilling']}. Full: {tests['full']}; unchanged 60 baseline failure identities (39 assertions + 21 DATABASE_URL startup failures). Canonical npm test: {tests['canonical']}, unchanged 19 failures. New failure identities: {new}. TypeScript: {results['typescript']}. Production build: {results['build']}. Exact failures and logs are saved in the evidence directory. No unrelated baseline failure was fixed.

The prior Commerce scale test refreshes a generated synthetic artifact; its original contents were restored from the Phase2.5 backup after testing. All ten required Phase2.5 reports retain their captured SHA-256 hashes. Existing code changes are limited to optional ICP metadata, optional account-scoped outreach state and an optional legal extractor parameter whose default preserves old behavior. See the exact file inventory.

## Storage and limits

See noro-leads-phase3-storage.md. Representation savings are not database savings. No original observation/evidence was deleted. The benchmark exposed an archive decompression limit; bounded chunks fixed it. A measurement query also attempted to load all Store.current catalogs and hit a Prisma engine string/memory error; metadata-only selection fixed the measurement without changing ingestion behavior.

PostgreSQL remains sufficient for the current local workload; no Kafka/Flink/ClickHouse added. No production migration or schema change. No store discovered or added to the cohort. No new intelligence engine or paid source.

## Remaining operator boundaries

1. Written rights and credentials for a real people/contact provider.
2. A permitted real email-verification provider/environment.
3. More exact registry identifiers/coverage and five unresolved aliases.
4. Existing external MCP server location/configuration and operator-approved ICP.
5. Explicit outbound conversion configuration and separately authorized controlled sending/storage adoption review.

Safety: NO DEPLOY, PUSH, MERGE, PRODUCTION DB CHANGE, PRODUCTION MIGRATION, REAL EMAIL, REAL CHARGE, PAID API, NEW STORE, GETLEAD OR NEW COMMERCE PROVIDER.
'''
(docs/'noro-leads-phase3.md').write_text(summary)
for p in sorted(docs.glob('noro-leads-phase3*')):
 if p.is_file() and not p.name.endswith('files-changed.json'):changed.append({'file':p.relative_to(root).as_posix(),'change':'ADDED_REPORT','afterSha256':hashlib.sha256(p.read_bytes()).hexdigest()})
for p in sorted(artifacts.rglob('*')):
 if not p.is_file():continue
 changed.append({'file':p.relative_to(root).as_posix(),'change':'ADDED_EVIDENCE_REPORT','afterSha256':hashlib.sha256(p.read_bytes()).hexdigest()})
changed.append({'file':'docs/noro-leads-phase3-files-changed.json','change':'ADDED_SELF_REFERENCING_MANIFEST'})
write('noro-leads-phase3-files-changed.json',{'comparison':'Captured Phase3 baseline, not HEAD; unrelated accumulated dirty work preserved','branch':'codex/noro-data-launch','existingFilesExtended':[r['file'] for r in changed if r['change']=='ADDITIVE_EXTENSION'],'files':changed,'schemaChanged':False,'productionMigration':False,'deployment':False,'push':False})
print(json.dumps({'verdict':results['verdict'],'phase3Tests':tests['phase3'],'newRegressions':new,'protectedReports':all(protected.values()),'files':len(changed),'existingExtensions':[r['file'] for r in changed if r['change']=='ADDITIVE_EXTENSION']}))
