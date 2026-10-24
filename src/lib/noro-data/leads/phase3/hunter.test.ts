import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SOURCE_LICENSES} from '../../licensing';
import {HunterEmailProvider,HunterEmailVerificationProvider,fileHunterBudget,hunterProvidersFromEnv,hunterTermsRecorded,type HunterBudget} from './hunter';
import {contactAllowed,personAllowed,realRights} from './providers';
import {purgeExpiredContacts} from './pipeline';
import type {CompanyContext,EmailCandidate,PersonCandidate,QualifiedLead} from './types';
import type {OutreachState} from '../../outreach/types';

// TEST ONLY: no network. Hunter terms are recorded only inside withTerms and restored afterwards.
const TEST_KEY='test-only-key-never-real';
async function withTerms<T>(fn:()=>Promise<T>,ttlSeconds=7*86_400){const original=SOURCE_LICENSES.hunter;SOURCE_LICENSES.hunter={...original,storagePermitted:true,cachingPermitted:true,permittedTtlSeconds:ttlSeconds,legal:'CLEARED WITH CONDITIONS'};try{return await fn();}finally{SOURCE_LICENSES.hunter=original;}}
const company={accountId:'test-only-account',companyId:'company:test-only',domain:'test-only-shop.invalid'} as CompanyContext;
const person={personId:'person:wikidata:Q9990200001',companyId:company.companyId,fullName:'Test Only Chief',title:'CEO (as recorded by Wikidata)',seniority:null,roleCategory:'CEO',profileUrl:null,source:'wikidata',sourceReference:'https://www.wikidata.org/wiki/Q9990200001',retrievedAt:new Date().toISOString(),confidence:0,storagePolicy:'reusable_attributed',evidenceIds:['e1'],reality:'REAL',policy:{source:'wikidata',storagePolicy:'reusable_attributed',rightsConfirmed:true,customerUsePermitted:true,expiresAt:null,attribution:'Wikidata, CC0'}} as PersonCandidate;
function fake(responses:{status:number;body:unknown}[]){const calls:{url:string;headers:Record<string,string>}[]=[];return {calls,fetchImpl:async(url:string,init?:RequestInit)=>{calls.push({url,headers:init?.headers as Record<string,string>});const r=responses.shift()??{status:500,body:{}};return new Response(JSON.stringify(r.body),{status:r.status});}};}
const counting=()=>{const kinds:string[]=[];return {kinds,budget:{reserve:async(k:'email-finder'|'email-verifier')=>{kinds.push(k);}} as HunterBudget};};
const found=(email:string,extra:Record<string,unknown>={})=>({status:200,body:{data:{email,source_type:'found',sources:[{uri:'https://test-only-shop.invalid/pages/team',domain:'test-only-shop.invalid'}],...extra}}});

test('TEST ONLY Hunter stays off unless enabled, keyed, capped, rooted and its terms are recorded',async()=>{
 assert.equal(hunterTermsRecorded(),false,'committed licence stays blocked until the owner records terms');
 const base={NORO_HUNTER_ENABLED:'1',HUNTER_API_KEY:TEST_KEY,NORO_HUNTER_LOOKUP_CAP:'3',NORO_HUNTER_CREDIT_CAP:'3',NORO_DATA_ROOT:'/tmp/test-only'};
 assert.equal(hunterProvidersFromEnv({}).reason,'hunter_disabled');
 assert.equal(hunterProvidersFromEnv({...base,HUNTER_API_KEY:''}).reason,'hunter_api_key_missing');
 assert.equal(hunterProvidersFromEnv({...base,NORO_HUNTER_LOOKUP_CAP:'0'}).reason,'hunter_lookup_cap_required');
 assert.equal(hunterProvidersFromEnv({...base,NORO_HUNTER_CREDIT_CAP:undefined}).reason,'hunter_credit_cap_required');
 assert.equal(hunterProvidersFromEnv({...base,NORO_DATA_ROOT:undefined}).reason,'hunter_budget_root_required');
 assert.equal(hunterProvidersFromEnv(base).reason,'hunter_terms_not_recorded');
 await withTerms(async()=>{const r=hunterProvidersFromEnv(base);assert.equal(r.reason,null);assert.equal(r.emails?.reality,'REAL');});
});

test('TEST ONLY Hunter discovery returns only published same-domain addresses and keeps the key out of URLs',async()=>{
 await withTerms(async()=>{
  const {calls,fetchImpl}=fake([found('Chief@Test-Only-Shop.invalid'),{status:200,body:{data:{email:'guess@test-only-shop.invalid',source_type:'generated',sources:[]}}},found('chief@elsewhere.invalid'),{status:451,body:{errors:[{id:'claimed_email'}]}},{status:200,body:{data:{email:null}}}]);
  const {kinds,budget}=counting(),now=new Date('2026-10-13T12:00:00Z'),provider=new HunterEmailProvider({apiKey:TEST_KEY,budget,fetchImpl,now:()=>now});
  const [hit]=await provider.discover(person,company);
  assert.deepEqual([hit.email,hit.state,hit.reality,hit.storagePolicy,hit.source,hit.policy.expiresAt],['chief@test-only-shop.invalid','PUBLICLY_EVIDENCED','REAL','ttl_cache_noro_owned','hunter','2026-10-20T12:00:00.000Z']);
  assert.equal(hit.sourceReference,'https://test-only-shop.invalid/pages/team');assert.equal(hit.evidenceIds.length,2);
  for(let i=0;i<4;i++)assert.deepEqual(await provider.discover(person,company),[]);
  assert.equal(kinds.filter(k=>k==='email-finder').length,5);
  for(const c of calls){assert.ok(!c.url.includes(TEST_KEY)&&!c.url.includes('api_key'));assert.equal(c.headers['X-API-KEY'],TEST_KEY);assert.match(c.url,/^https:\/\/api\.hunter\.io\/v2\/email-finder\/found\?/);}
  assert.equal(new URL(calls[0].url).searchParams.get('domain'),'test-only-shop.invalid');
  await assert.rejects(new HunterEmailProvider({apiKey:TEST_KEY,budget,fetchImpl:fake([{status:401,body:{}}]).fetchImpl}).discover(person,company),/hunter_email_finder_http_401/);
 });
 const {calls,fetchImpl}=fake([found('chief@test-only-shop.invalid')]),{kinds,budget}=counting();
 assert.deepEqual(await new HunterEmailProvider({apiKey:TEST_KEY,budget,fetchImpl}).discover(person,company),[],'no lookup without recorded terms');
 assert.deepEqual([calls.length,kinds.length],[0,0]);
});

test('TEST ONLY Hunter verification maps statuses strictly and polls bounded on 202',async()=>{
 const candidate={email:'chief@test-only-shop.invalid',source:'hunter',reality:'REAL'} as EmailCandidate;
 const v=(data:Record<string,unknown>)=>({status:200,body:{data:{email:candidate.email,verification:{date:'2026-10-12'},...data}}});
 const run=async(responses:{status:number;body:unknown}[])=>new HunterEmailVerificationProvider({apiKey:TEST_KEY,budget:counting().budget,fetchImpl:fake(responses).fetchImpl,sleep:async()=>{},maxPolls:2}).verify(candidate);
 const ok=await run([v({status:'valid',smtp_check:true,accept_all:false})]);
 assert.deepEqual([ok.status,ok.verificationMethod,ok.verifiedAt,ok.reality],['VERIFIED','HUNTER_EMAIL_VERIFIER_SMTP','2026-10-12T00:00:00.000Z','REAL']);assert.match(ok.evidenceHash!,/^[a-f0-9]{64}$/);assert.ok(ok.providerReference);
 assert.equal((await run([v({status:'valid',smtp_check:false})])).status,'UNKNOWN');
 assert.equal((await run([v({status:'valid',smtp_check:true,verification:null})])).status,'UNKNOWN');
 assert.equal((await run([v({status:'accept_all',smtp_check:true,accept_all:true})])).status,'CATCH_ALL');
 assert.equal((await run([v({status:'invalid'})])).status,'INVALID');
 assert.equal((await run([v({status:'webmail'})])).status,'RISKY');
 assert.equal((await run([{status:202,body:{}},v({status:'valid',smtp_check:true})])).status,'VERIFIED');
 assert.deepEqual([(await run([{status:202,body:{}},{status:202,body:{}},{status:202,body:{}}])).verificationMethod],['HUNTER_EMAIL_VERIFIER_PENDING']);
 assert.equal((await run([{status:451,body:{}}])).status,'INVALID');
 assert.equal((await run([{status:200,body:{data:{email:'other@test-only-shop.invalid',status:'valid',smtp_check:true,verification:{date:'2026-10-12'}}}}])).status,'UNKNOWN');
 await assert.rejects(new HunterEmailVerificationProvider({apiKey:TEST_KEY,budget:counting().budget}).verify({...candidate,source:'fixture'}),/hunter_verifier_requires_hunter_contact/);
});

test('TEST ONLY Hunter budget: persistent request and credit caps, account check required, duplicate requests refused',async()=>{
 const path=join(await mkdtemp(join(tmpdir(),'noro-hunter-budget-')),'providers','hunter-budget.json');
 let clock=Date.parse('2026-10-13T12:00:00Z');const limits={requestCap:3,creditCap:3,now:()=>clock},b=()=>fileHunterBudget(path,limits);
 await assert.rejects(b().reserve('email-finder','k1'),/hunter_account_check_required/,'no billable request before an account-plan check');
 await b().recordAccountCheck(1.5);
 await b().reserve('email-finder','k1');
 await assert.rejects(b().reserve('email-finder','k1'),/hunter_duplicate_request_refused/,'a retry of the same lookup never spends again');
 await b().reserve('email-verifier','v1');
 await assert.rejects(b().reserve('email-verifier','v2'),/hunter_account_credits_insufficient/,'existing credits bound the spend');
 await b().recordAccountCheck(100);
 await b().reserve('email-verifier','v2');
 await assert.rejects(b().reserve('email-finder','k2'),/hunter_lookup_cap_reached/,'3 requests maximum');
 const credit=join(await mkdtemp(join(tmpdir(),'noro-hunter-budget-')),'b.json'),c=fileHunterBudget(credit,{requestCap:10,creditCap:2.5,now:()=>clock});
 await c.recordAccountCheck(100);await c.reserve('email-finder','a');await c.reserve('email-finder','b');
 await assert.rejects(c.reserve('email-finder','c'),/hunter_credit_cap_reached/);await c.reserve('email-verifier','d');
 clock+=2*86_400_000;await assert.rejects(fileHunterBudget(path,{...limits,requestCap:10,creditCap:10}).reserve('email-finder','k9'),/hunter_account_check_required/,'stale account check');
 const {calls,fetchImpl}=fake([found('chief@test-only-shop.invalid')]);
 await withTerms(async()=>assert.rejects(new HunterEmailProvider({apiKey:TEST_KEY,budget:b(),fetchImpl}).discover(person,company),/hunter_lookup_cap_reached/));
 assert.equal(calls.length,0,'no call is made once a cap is reached');
});

test('TEST ONLY account-scoped contact rights: bounded cache only, never shared, never a person source',async()=>{
 const now=new Date('2026-10-13T12:00:00Z');
 const email=(ttlDays:number):EmailCandidate=>({email:'chief@test-only-shop.invalid',personId:person.personId,companyId:company.companyId,source:'hunter',sourceReference:'https://test-only-shop.invalid/pages/team',discoveredAt:now.toISOString(),storagePolicy:'ttl_cache_noro_owned',evidenceIds:['e'],state:'PUBLICLY_EVIDENCED',reality:'REAL',policy:{source:'hunter',storagePolicy:'ttl_cache_noro_owned',rightsConfirmed:true,customerUsePermitted:true,expiresAt:new Date(now.getTime()+ttlDays*86_400_000).toISOString(),attribution:null}});
 const provider={reality:'REAL'} as const;
 assert.equal(contactAllowed(email(7),person,company,provider as never),false,'blocked until terms are recorded');
 await withTerms(async()=>{
  assert.equal(realRights('hunter','REAL'),false,'never shared');assert.equal(realRights('hunter','REAL','account'),true);
  assert.equal(contactAllowed(email(7),person,company,provider as never),true);
  assert.equal(contactAllowed(email(8),person,company,provider as never),false,'cache period beyond the licence');
  assert.equal(contactAllowed({...email(7),storagePolicy:'reusable_attributed',policy:{...email(7).policy,storagePolicy:'reusable_attributed'}},person,company,provider as never),false);
  assert.equal(personAllowed({...person,source:'hunter',policy:{...person.policy,source:'hunter'}},company,provider as never),false);
 });
 assert.equal(realRights('wikidata','REAL'),true,'existing shared licences unchanged');
});

test('TEST ONLY expired account-scoped contacts are deleted from saved leads',()=>{
 const lead=(id:string,expiresAt:string)=>({leadId:id,email:'chief@test-only-shop.invalid',personId:person.personId,status:'OUTREACH_READY',emailVerificationStatus:'VERIFIED',blockers:[],updatedAt:'',contactProvenance:{person,email:{policy:{storagePolicy:'ttl_cache_noro_owned',expiresAt}},verification:{}}}) as unknown as QualifiedLead;
 const reusable={...lead('keep-reusable','2000-01-01T00:00:00Z'),contactProvenance:{person,email:{policy:{storagePolicy:'reusable_attributed',expiresAt:null}}}} as unknown as QualifiedLead;
 const state={phase3:{leads:[lead('expired','2026-10-13T11:00:00Z'),lead('current','2026-10-20T00:00:00Z'),reusable]}} as unknown as OutreachState;
 assert.equal(purgeExpiredContacts(state,Date.parse('2026-10-13T12:00:00Z')),1);
 const [expired,current,kept]=state.phase3!.leads;
 assert.deepEqual([expired.email,expired.status,expired.emailVerificationStatus,expired.contactProvenance,expired.blockers],[null,'PERSON_FOUND','UNKNOWN',undefined,['CONTACT_CACHE_EXPIRED']]);
 assert.equal(current.email,'chief@test-only-shop.invalid');assert.equal(kept.email,'chief@test-only-shop.invalid');
});
