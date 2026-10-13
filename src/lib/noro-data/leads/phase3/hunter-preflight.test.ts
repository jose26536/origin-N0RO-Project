import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SOURCE_LICENSES} from '../../licensing';
import type {Signal} from '../../commerce/intelligence/types';
import type {OutreachMessage,OutreachState} from '../../outreach/types';
import {createMemoryStore} from '../../store';
import {saveIcp} from '../icp';
import {auditContactRetention,companyDraftGates,contactHash,hunterAccountPreflight,hunterConfigPreflight,hunterLicensingPreflight,type CompanyGateDeps} from './hunter-preflight';
import {icpDigest} from './icp-lifecycle';
import {purgeExpiredContacts} from './pipeline';
import type {CompanyContext,PersonCandidate,QualifiedLead,SourcePolicy} from './types';

// TEST ONLY: synthetic fixtures, no network, no database. Licence changes are restored after each use.
const TEST_KEY='test-only-key-never-real',EMAIL='chief@test-only-shop.invalid',at='2026-10-13T12:00:00.000Z';
async function withLicence<T>(patch:Partial<typeof SOURCE_LICENSES.hunter>,fn:()=>Promise<T>){const original=SOURCE_LICENSES.hunter;SOURCE_LICENSES.hunter={...original,...patch};try{return await fn();}finally{SOURCE_LICENSES.hunter=original;}}
const TERMS={storagePermitted:true,cachingPermitted:true,permittedTtlSeconds:7*86_400,legal:'CLEARED WITH CONDITIONS' as const};
const empty=():OutreachState=>({messages:[],approvals:[],events:[],disabledCampaigns:[],suppressions:[]});

test('TEST ONLY licensing pre-flight: committed Hunter entry is BLOCKED for missing terms, and unsafe entries FAIL',async()=>{
 const g=hunterLicensingPreflight();
 assert.equal(g.status,'BLOCKED');
 assert.deepEqual(g.detail,['legal_status_LEGAL_TERMS_UNVERIFIED','storage_permission_not_recorded','caching_permission_not_recorded','retention_days=90','vendor_stated_cache_seconds=none']);
 await withLicence(TERMS,async()=>assert.equal(hunterLicensingPreflight().status,'PASS'));
 await withLicence({...TERMS,redistributionPermitted:true},async()=>{const r=hunterLicensingPreflight();assert.equal(r.status,'FAIL');assert.ok(r.detail.includes('licence_must_not_allow_redistribution'));});
 await withLicence({...TERMS,accountScopedOnly:false},async()=>assert.ok(hunterLicensingPreflight().detail.includes('licence_must_be_account_scoped')));
});

test('TEST ONLY config pre-flight reports presence only, never the key, and enforces the approved cap',async()=>{
 const off=await hunterConfigPreflight({});
 assert.deepEqual([off.gate.status,off.gate.detail[0],off.enabled,off.keyPresent,off.cap,off.creditCap,off.budget],['BLOCKED','hunter_disabled',false,false,null,null,null]);
 const root=await mkdtemp(join(tmpdir(),'noro-hunter-preflight-'));
 const env={NORO_HUNTER_ENABLED:'1',HUNTER_API_KEY:TEST_KEY,NORO_HUNTER_LOOKUP_CAP:'6',NORO_HUNTER_CREDIT_CAP:'3',NORO_DATA_ROOT:root};
 const blocked=await hunterConfigPreflight(env);
 assert.deepEqual([blocked.gate.status,blocked.gate.detail[0],blocked.keyPresent,blocked.cap,blocked.budget?.fileExists,blocked.budget?.used],['BLOCKED','hunter_terms_not_recorded',true,6,false,0]);
 assert.ok(!JSON.stringify(blocked).includes(TEST_KEY),'key value never appears in the report');
 assert.equal((await hunterConfigPreflight(env,{approvedCap:3})).gate.status,'FAIL');
 assert.deepEqual((await hunterConfigPreflight({...env,NORO_HUNTER_CREDIT_CAP:'5'},{approvedCredits:3})).gate.detail[0],'credit_cap_exceeds_owner_approval');
 await mkdir(join(root,'providers'),{recursive:true});await writeFile(join(root,'providers','hunter-budget.json'),JSON.stringify({requestCap:6,creditCap:3,reservations:[{at,kind:'email-finder',key:'k',credits:1}],account:{checkedAt:at,creditsRemaining:10}}));
 await withLicence(TERMS,async()=>{const r=await hunterConfigPreflight(env);assert.deepEqual([r.gate.status,r.budget?.used,r.budget?.creditsReserved,r.budget?.accountCheckedAt,r.budget?.fileExists],['PASS',1,1,at,true]);});
});

test('TEST ONLY account pre-flight returns plan and remaining requests without the holder identity; key only in header',async()=>{
 const calls:{url:string;headers:Record<string,string>}[]=[];
 const fetchImpl=async(url:string,init?:RequestInit)=>{calls.push({url,headers:init?.headers as Record<string,string>});return new Response(JSON.stringify({data:{first_name:'Test',last_name:'Holder',email:'holder@test-only.invalid',plan_name:'Starter',plan_level:1,reset_date:'2026-11-01',team_id:7,requests:{credits:{used:2,available:2000,remaining:1998},searches:{used:1,available:2000,remaining:1999},verifications:{used:1,available:2000,remaining:1999}}}}),{status:200});};
 const r=await hunterAccountPreflight(TEST_KEY,fetchImpl);
 assert.deepEqual([r.gate.status,r.plan,r.remaining?.credits],['PASS',{name:'Starter',level:1,resetDate:'2026-11-01'},{used:2,available:2000,remaining:1998}]);
 assert.ok(!/holder|Test|team/i.test(JSON.stringify(r)),'holder identity is dropped');
 assert.equal(calls[0].url,'https://api.hunter.io/v2/account');assert.equal(calls[0].headers['X-API-KEY'],TEST_KEY);
 assert.deepEqual((await hunterAccountPreflight(TEST_KEY,async()=>new Response('{}',{status:401}))).gate.detail,['hunter_api_key_invalid']);
 let called=false;assert.equal((await hunterAccountPreflight('',async()=>{called=true;return new Response('{}');})).gate.status,'BLOCKED');assert.equal(called,false);
});

const ACCOUNT='test-only-account',COMPANY='company:test-only',STORE='store:test-only';
const signal={signalId:'test-only:signal',accountId:ACCOUNT,storeId:STORE,domainId:'domain:test-only',companyId:COMPANY,signalType:'CATALOG_EXPANSION',signalVersion:'v1',ruleVersion:'v1',generatedAt:at,windowStart:'2026-10-06T01:00:00Z',windowEnd:at,validFrom:at,validUntil:null,status:'ACTIVE',confidence:'HIGH',severity:'LOW',featureValues:{},observationIds:['t0','t1'],eventIds:['ev'],evidenceIds:['e'],explanationFacts:['2 products were added between complete comparable observations.'],signalFingerprint:'fp',supersedesId:null,createdAt:at,updatedAt:at,policyVersion:'v1'} as Signal;
const context=(over:Partial<CompanyContext>={}):CompanyContext=>({accountId:ACCOUNT,companyId:COMPANY,legalName:'Test Only Limited',domain:'test-only-shop.invalid',storeIds:[STORE],identity:'WEBSITE_CORROBORATED',identityEvidenceIds:['legal-1','legal-2'],identityAuditValid:true,signals:[signal],validSignalIds:[signal.signalId],suppressed:false,limitations:[],...over});
const wikidataPolicy:SourcePolicy={source:'wikidata',storagePolicy:'reusable_attributed',rightsConfirmed:true,customerUsePermitted:true,expiresAt:null,attribution:'Wikidata, CC0'};
const person={personId:'person:wikidata:Q9990400001',companyId:COMPANY,fullName:'Test Only Chief',title:'CEO (as recorded by Wikidata)',seniority:null,roleCategory:'CEO',profileUrl:null,source:'wikidata',sourceReference:'https://www.wikidata.org/wiki/Q9990400001',retrievedAt:at,confidence:0,storagePolicy:'reusable_attributed',evidenceIds:['p'],reality:'REAL',policy:wikidataPolicy} as PersonCandidate;
async function deps(over:{company?:CompanyContext|null;people?:PersonCandidate[];listed?:boolean;approved?:boolean;steps?:number}={}):Promise<CompanyGateDeps>{
 const icp=await saveIcp(createMemoryStore(),ACCOUNT,{name:'TEST ONLY ICP'}),state=empty();
 state.phase3={leads:[],icps:over.approved===false?[]:[{icpId:icp.id,version:1,contentHash:icpDigest(icp),status:'APPROVED',approvedAt:at,approvedBy:'test-only:owner'}],credits:[],replies:[],operations:{}};
 return {source:{load:async(a,c)=>a===ACCOUNT&&c===COMPANY?(over.company===undefined?context():over.company):null},people:{reality:'REAL',findDecisionMakers:async()=>over.people??[person]},readState:async()=>state,icps:async()=>[icp],
  lists:async()=>[{id:'list:test-only',items:over.listed===false?[]:[{entityId:COMPANY,payload:{companyId:COMPANY}}]}],campaigns:async()=>[{id:'campaign:test-only',accountId:ACCOUNT,listId:'list:test-only',steps:Array.from({length:over.steps??1},()=>({type:'email'}))}],env:{},at};
}
const status=(r:{gates:{gate:string;status:string}[]})=>Object.fromEntries(r.gates.map(g=>[g.gate,g.status]));

test('TEST ONLY company gates: company side can PASS on local data while Hunter stays BLOCKED and contact steps stay NOT_CHECKED',async()=>{
 // Synthetic non-reserved name; nothing is fetched.
 const r=await companyDraftGates(await deps({company:context({domain:'synthetic-test-only-shop.com'})}),ACCOUNT,COMPANY);
 assert.deepEqual(status(r),{company_identity:'PASS',real_domain:'PASS',active_signal:'PASS',decision_maker:'PASS',approved_icp:'PASS',owned_list:'PASS',owned_campaign:'PASS',existing_leads:'FAIL',hunter_terms:'BLOCKED',hunter_config:'BLOCKED',email_discovery:'NOT_CHECKED',email_verification:'NOT_CHECKED'});
 assert.deepEqual([r.companySideReady,r.draftReady,r.liveLookupBlockedBy],[true,false,['hunter_terms','hunter_config']]);
});

test('TEST ONLY company gates fail closed on each missing company-side prerequisite',async()=>{
 const missing=await companyDraftGates(await deps({company:null}),ACCOUNT,COMPANY);
 assert.equal(status(missing).company_identity,'FAIL');assert.equal(status(missing).active_signal,'NOT_CHECKED');assert.equal(missing.companySideReady,false);
 assert.equal(status(await companyDraftGates(await deps(),'test-only-other-account',COMPANY)).company_identity,'FAIL','other tenant cannot load the company');
 const fixture=await companyDraftGates(await deps(),ACCOUNT,COMPANY);
 assert.deepEqual([status(fixture).real_domain,fixture.companySideReady],['FAIL',false],'reserved .invalid fixture domains never count as real prospects');
 const quiet=await companyDraftGates(await deps({company:context({signals:[],validSignalIds:[]})}),ACCOUNT,COMPANY);
 assert.equal(status(quiet).active_signal,'FAIL');assert.ok(quiet.gates.find(g=>g.gate==='active_signal')!.detail.includes('eligibility=NO_ACTIVE_SIGNAL'));
 assert.equal(status(await companyDraftGates(await deps({company:context({identityAuditValid:false})}),ACCOUNT,COMPANY)).company_identity,'FAIL');
 assert.equal(status(await companyDraftGates(await deps({people:[]}),ACCOUNT,COMPANY)).decision_maker,'FAIL');
 assert.equal(status(await companyDraftGates(await deps({approved:false}),ACCOUNT,COMPANY)).approved_icp,'FAIL');
 assert.equal(status(await companyDraftGates(await deps({listed:false}),ACCOUNT,COMPANY)).owned_list,'FAIL');
 assert.equal(status(await companyDraftGates(await deps({steps:4}),ACCOUNT,COMPANY)).owned_campaign,'FAIL');
});

const hunterPolicy=(expiresAt:string|null):SourcePolicy=>({source:'hunter',storagePolicy:'ttl_cache_noro_owned',rightsConfirmed:true,customerUsePermitted:true,expiresAt,attribution:null});
function retentionState(expiresAt:string|null){
 const s=empty(),provenance={person,email:{email:EMAIL,personId:person.personId,companyId:COMPANY,source:'hunter',sourceReference:'https://test-only-shop.invalid/pages/team',discoveredAt:'2026-10-01T12:00:00.000Z',storagePolicy:'ttl_cache_noro_owned' as const,evidenceIds:['h'],state:'PUBLICLY_EVIDENCED' as const,reality:'REAL' as const,policy:hunterPolicy(expiresAt)},verification:{status:'VERIFIED' as const,verificationMethod:'HUNTER_EMAIL_VERIFIER_SMTP',verifiedAt:at,providerReference:'hunter:email-verifier:x',evidenceHash:'x',reality:'REAL' as const}};
 const lead={leadId:'lead:test-only',accountId:ACCOUNT,companyId:COMPANY,companyResolutionStatus:'WEBSITE_CORROBORATED',domain:'test-only-shop.invalid',storeIds:[STORE],personId:person.personId,personName:person.fullName,personTitle:person.title,contactProvenance:provenance,email:EMAIL,emailVerificationStatus:'VERIFIED',signalIds:[signal.signalId],whyNow:[],companyEvidenceIds:[],personEvidenceIds:[],signalEvidenceIds:[],confidence:'HIGH',status:'OUTREACH_READY',reality:'REAL',blockers:[],createdAt:at,updatedAt:at} as QualifiedLead;
 s.phase3={leads:[lead],icps:[],credits:[],replies:[],operations:{}};
 s.messages.push({id:'message:test-only',accountId:ACCOUNT,campaignId:'campaign:test-only',contactId:person.personId,companyId:COMPANY,step:0,waitHours:0,subject:'s',body:'b',sender:null,recipient:EMAIL,target:{companyId:COMPANY,personId:person.personId,email:EMAIL,name:person.fullName,companyName:'Test Only Limited',title:person.title,source:'hunter',provenance,freshness:provenance.email.discoveredAt,confidence:0},evidence:{},personalizationStatus:'EVIDENCE_BACKED',explanation:'',status:'DRAFT',createdAt:at,approvalId:null,scheduledAt:null,attempt:0,idempotencyKey:'k',providerId:null,sendingAt:null,sentAt:null,lastError:null,unsubscribeToken:null,wireBody:null,replyAddress:null,conversationId:'c'} as OutreachMessage);
 s.events.push({id:'event:test-only',eventId:'k',accountId:ACCOUNT,campaignId:'campaign:test-only',messageId:'message:test-only',contactId:person.personId,companyId:COMPANY,evidenceHash:'h',kind:'OUTREACH_DRAFT_CREATED',at,source:'noro-phase3-evidence-draft',providerId:null});
 s.suppressions.push({email:EMAIL,campaignId:null,reason:'OUTREACH_UNSUBSCRIBED'});
 return s;
}

test('TEST ONLY retention audit: finds expired lead and draft copies without printing addresses; the purge clears both and keeps the suppression',()=>{
 const later=Date.parse('2026-10-09T12:00:00.000Z'),s=retentionState('2026-10-08T12:00:00.000Z');
 const before=auditContactRetention(s,later);
 assert.deepEqual(before.findings.map(f=>f.code),['LEAD_CONTACT_EXPIRED_NOT_PURGED','DRAFT_RETAINS_EXPIRED_CONTACT','SUPPRESSION_RETAINS_ADDRESS']);
 assert.deepEqual([before.leads.accountScoped,before.messages.accountScoped,before.events.containingContact],[1,1,0]);
 assert.ok(before.findings.every(f=>f.contact===contactHash(EMAIL)));
 assert.ok(!JSON.stringify(before).toLowerCase().includes(EMAIL),'no address in the report');
 assert.equal(auditContactRetention(s,Date.parse('2026-10-07T12:00:00.000Z')).findings.filter(f=>f.code!=='SUPPRESSION_RETAINS_ADDRESS').length,0,'nothing is flagged before expiry');
 purgeExpiredContacts(s,later);
 assert.deepEqual(auditContactRetention(s,later).findings.map(f=>f.code),[],'lead and draft copies are gone');
 assert.deepEqual([s.messages[0].recipient,s.messages[0].status,s.suppressions[0].email],['','DRAFT',EMAIL]);
});

test('TEST ONLY retention audit flags account-scoped contacts with no expiry and copies leaked into events',()=>{
 const s=retentionState(null);s.events[0].source=`leak ${EMAIL}`;
 assert.deepEqual(auditContactRetention(s,Date.parse(at)).findings.map(f=>f.code),['LEAD_CONTACT_WITHOUT_EXPIRY','DRAFT_CONTACT_WITHOUT_EXPIRY','EVENT_CONTAINS_CONTACT','SUPPRESSION_RETAINS_ADDRESS']);
 assert.equal(auditContactRetention(empty()).findings.length,0);
});
