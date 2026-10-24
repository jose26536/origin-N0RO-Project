import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {contactRetentionSeconds,licenseForProvider} from '../../licensing';
import type {OutreachState} from '../../outreach/types';
import type {SavedIcp} from '../icp';
import {HUNTER_SOURCE,hunterBudgetPath,hunterProvidersFromEnv,hunterTermsRecorded} from './hunter';
import {icpDigest} from './icp-lifecycle';
import {approvedIcp,eligibility,matchesIcp,type CompanySource} from './pipeline';
import {realRights,type PeopleProvider} from './providers';
import type {SourcePolicy} from './types';

// Pre-flight for the Hunter contact path. Every check here is offline (licence table, environment flags, the
// local database through injected providers, one account outreach file) except hunterAccountPreflight, which
// is a live call and must only run with the owner's explicit approval. Email addresses are reported as hashes.
export type GateStatus='PASS'|'FAIL'|'BLOCKED'|'NOT_CHECKED';
export type Gate={gate:string;status:GateStatus;detail:string[]};
const gate=(name:string,status:GateStatus,...detail:string[]):Gate=>({gate:name,status,detail});
export const contactHash=(email:string)=>createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0,12);

export function hunterLicensingPreflight():Gate{
 const l=licenseForProvider(HUNTER_SOURCE),missing:string[]=[],broken:string[]=[];
 if(!['CLEARED','CLEARED WITH CONDITIONS'].includes(l.legal))missing.push(`legal_status_${l.legal}`);
 if(!l.storagePermitted)missing.push('storage_permission_not_recorded');
 if(!l.cachingPermitted)missing.push('caching_permission_not_recorded');
 if(!(contactRetentionSeconds(l)>0))missing.push('retention_period_not_recorded');
 if(l.accountScopedOnly!==true)broken.push('licence_must_be_account_scoped');
 if(l.redistributionPermitted)broken.push('licence_must_not_allow_redistribution');
 if(l.storagePolicy!=='ttl_cache_noro_owned')broken.push('storage_policy_must_be_ttl_cache_noro_owned');
 if(realRights(HUNTER_SOURCE,'REAL','shared'))broken.push('hunter_contacts_must_never_be_shared_across_accounts');
 if(broken.length)return gate('hunter_terms','FAIL',...broken,...missing);
 const retention=`retention_days=${contactRetentionSeconds(l)/86_400}`,vendor=`vendor_stated_cache_seconds=${l.permittedTtlSeconds||'none'}`;
 if(missing.length)return gate('hunter_terms','BLOCKED',...missing,retention,vendor);
 return gate('hunter_terms',hunterTermsRecorded()?'PASS':'FAIL',retention,vendor,`legal=${l.legal}`);
}

export type HunterConfigReport={gate:Gate;enabled:boolean;keyPresent:boolean;cap:number|null;creditCap:number|null;budget:{path:string;used:number;creditsReserved:number;accountCheckedAt:string|null;fileExists:boolean}|null};
// The key's value is never returned; only whether one is configured.
export async function hunterConfigPreflight(env:Record<string,string|undefined>=process.env,opts:{approvedCap?:number;approvedCredits?:number}={}):Promise<HunterConfigReport>{
 const enabled=env.NORO_HUNTER_ENABLED==='1',keyPresent=!!env.HUNTER_API_KEY?.trim(),capValue=Number(env.NORO_HUNTER_LOOKUP_CAP),cap=env.NORO_HUNTER_LOOKUP_CAP&&Number.isInteger(capValue)?capValue:null,creditValue=Number(env.NORO_HUNTER_CREDIT_CAP),creditCap=env.NORO_HUNTER_CREDIT_CAP&&Number.isFinite(creditValue)?creditValue:null;
 let budget:HunterConfigReport['budget']=null;
 if(env.NORO_DATA_ROOT){const path=hunterBudgetPath(env.NORO_DATA_ROOT);try{const raw=JSON.parse(await readFile(path,'utf8')),rows:{credits?:number}[]=raw.reservations??[];budget={path,used:rows.length,creditsReserved:rows.reduce((n,r)=>n+(r.credits??1),0),accountCheckedAt:raw.account?.checkedAt??null,fileExists:true};}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;budget={path,used:0,creditsReserved:0,accountCheckedAt:null,fileExists:false};}}
 const detail=[`enabled=${enabled}`,`key_present=${keyPresent}`,`request_cap=${cap??'unset'}`,`credit_cap=${creditCap??'unset'}`,`requests_reserved=${budget?.used??'n/a'}`,`credits_reserved=${budget?.creditsReserved??'n/a'}`,`account_checked_at=${budget?.accountCheckedAt??'never'}`,'each contact costs up to 1.5 credits in 2 requests (finder + verifier)'];
 if(creditCap!==null&&opts.approvedCredits!==undefined&&creditCap>opts.approvedCredits)return {gate:gate('hunter_config','FAIL','credit_cap_exceeds_owner_approval',...detail),enabled,keyPresent,cap,creditCap,budget};
 if(cap!==null&&opts.approvedCap!==undefined&&cap>opts.approvedCap)return {gate:gate('hunter_config','FAIL','cap_exceeds_owner_approval',...detail),enabled,keyPresent,cap,creditCap,budget};
 const reason=hunterProvidersFromEnv(env).reason;
 return {gate:gate('hunter_config',reason?'BLOCKED':'PASS',...(reason?[reason]:[]),...detail),enabled,keyPresent,cap,creditCap,budget};
}

type FetchLike=(url:string,init?:RequestInit)=>Promise<Response>;
type Remaining={used?:number;available?:number;remaining?:number};
// LIVE: GET /v2/account (documented as free). Returns plan and remaining requests only; the account holder's
// name, email and team are dropped.
export async function hunterAccountPreflight(apiKey:string,fetchImpl:FetchLike=fetch){
 if(!apiKey?.trim())return {gate:gate('hunter_account','BLOCKED','hunter_api_key_missing'),plan:null,remaining:null};
 const res=await fetchImpl('https://api.hunter.io/v2/account',{headers:{accept:'application/json','X-API-KEY':apiKey.trim()},signal:AbortSignal.timeout(25_000)});
 if(res.status!==200)return {gate:gate('hunter_account','FAIL',res.status===401?'hunter_api_key_invalid':`hunter_account_http_${res.status}`),plan:null,remaining:null};
 const d=(await res.json() as {data?:{plan_name?:string;plan_level?:number;reset_date?:string;requests?:Record<string,Remaining>}}).data??{};
 const pick=(r?:Remaining)=>r?{used:r.used??null,available:r.available??null,remaining:r.remaining??null}:null;
 const plan={name:d.plan_name??null,level:d.plan_level??null,resetDate:d.reset_date?String(d.reset_date):null};
 return {gate:gate('hunter_account',plan.name?'PASS':'FAIL',...(plan.name?[`plan=${plan.name}`]:['plan_missing_from_response'])),plan,remaining:{credits:pick(d.requests?.credits),searches:pick(d.requests?.searches),verifications:pick(d.requests?.verifications)}};
}

export type CompanyGateDeps={source:CompanySource;people:PeopleProvider;readState:(accountId:string)=>Promise<OutreachState>;icps:(accountId:string)=>Promise<SavedIcp[]>;lists:(accountId:string)=>Promise<{id:string;items:{entityId?:string|null;payload?:Record<string,unknown>}[]}[]>;campaigns:(accountId:string)=>Promise<{id:string;accountId:string;listId?:string|null;steps:{type:string}[]}[]>;env?:Record<string,string|undefined>;at?:string};
// Mirrors the createLeadDraft order. Email discovery and verification need live Hunter calls and are never run here.
export async function companyDraftGates(deps:CompanyGateDeps,accountId:string,companyId:string){
 const at=deps.at??new Date().toISOString(),gates:Gate[]=[],c=await deps.source.load(accountId,companyId),hunterGates=[hunterLicensingPreflight(),(await hunterConfigPreflight(deps.env??process.env)).gate];
 const live=[gate('email_discovery','NOT_CHECKED','requires a live Hunter Email Finder call (1 credit when an address is found)'),gate('email_verification','NOT_CHECKED','requires a live Hunter Email Verifier call (0.5 credit)')];
 if(!c||c.accountId!==accountId){gates.push(gate('company_identity','FAIL','company_not_resolved_for_account'));for(const g of ['real_domain','active_signal','decision_maker','approved_icp','owned_list','owned_campaign','existing_leads'])gates.push(gate(g,'NOT_CHECKED','company_identity_failed'));return summarize(accountId,companyId,[...gates,...hunterGates,...live]);}
 const identityOk=c.identityAuditValid&&c.identityEvidenceIds.length>0&&['REGISTRY_VERIFIED','WEBSITE_CORROBORATED'].includes(c.identity);
 gates.push(gate('company_identity',identityOk?'PASS':'FAIL',`identity=${c.identity}`,`audit_valid=${c.identityAuditValid}`,`evidence=${c.identityEvidenceIds.length}`));
 gates.push(reservedDomain(c.domain)?gate('real_domain','FAIL','reserved_test_domain_cannot_be_a_real_prospect',`domain=${c.domain}`):gate('real_domain','PASS',`domain=${c.domain}`));
 const e=eligibility(c,accountId,at);
 gates.push(gate('active_signal',e==='ELIGIBLE'?'PASS':'FAIL',`eligibility=${e}`,`valid_signals=${c.validSignalIds.length}/${c.signals.length}`));
 const people=(await deps.people.findDecisionMakers(c,[],[])).filter(p=>p.reality==='REAL');
 gates.push(gate('decision_maker',people.length?'PASS':'FAIL',`people_provider=${deps.people.reality}`,`real_people=${people.length}`,...people.map(p=>`role=${p.roleCategory}`)));
 const state=await deps.readState(accountId),roles=people.length?people.map(p=>p.roleCategory):[''];
 const icps=(await deps.icps(accountId)).filter(icp=>approvedIcp(state.phase3?.icps.filter(i=>i.icpId===icp.id).sort((a,b)=>b.version-a.version)[0],icpDigest(icp)));
 const matching=icps.filter(icp=>roles.some(r=>matchesIcp(icp,c,r)));
 gates.push(gate('approved_icp',matching.length?'PASS':'FAIL',`approved_icps=${icps.length}`,`matching=${matching.length}`));
 const lists=(await deps.lists(accountId)).filter(l=>l.items.some(i=>i.entityId===companyId||i.payload?.companyId===companyId));
 gates.push(gate('owned_list',lists.length?'PASS':'FAIL',`lists_with_company=${lists.length}`));
 const campaigns=(await deps.campaigns(accountId)).filter(k=>k.accountId===accountId&&lists.some(l=>l.id===k.listId)&&k.steps.filter(s=>s.type==='email').length<=3);
 gates.push(gate('owned_campaign',campaigns.length?'PASS':'FAIL',`campaigns_on_list_within_3_steps=${campaigns.length}`));
 const leads=state.phase3?.leads.filter(l=>l.accountId===accountId&&l.companyId===companyId)??[],ready=leads.filter(l=>l.status==='OUTREACH_READY'&&l.emailVerificationStatus==='VERIFIED'&&!!l.email);
 gates.push(gate('existing_leads',ready.length?'PASS':'FAIL',`leads=${leads.length}`,`outreach_ready=${ready.length}`,...[...new Set(leads.flatMap(l=>l.blockers))].map(b=>`blocker=${b}`)));
 return summarize(accountId,companyId,[...gates,...hunterGates,...live]);
}
// RFC 2606 / RFC 6761 names never belong to a real company.
export const reservedDomain=(domain:string)=>/(^|\.)(invalid|test|example|localhost|local)$/i.test(domain)||/(^|\.)example\.(com|net|org)$/i.test(domain);
const COMPANY_SIDE=['company_identity','real_domain','active_signal','decision_maker','approved_icp','owned_list','owned_campaign'];
function summarize(accountId:string,companyId:string,gates:Gate[]){
 const companySideReady=COMPANY_SIDE.every(n=>gates.find(g=>g.gate===n)?.status==='PASS');
 return {accountId,companyId,gates,companySideReady,liveLookupBlockedBy:gates.filter(g=>g.gate.startsWith('hunter_')&&g.status!=='PASS').map(g=>g.gate),draftReady:gates.every(g=>g.status==='PASS')};
}

// Where an account-scoped contact can sit in the account outreach file.
export const CONTACT_FIELDS={lead:['phase3.leads[].email','phase3.leads[].contactProvenance'],draft:['messages[].recipient','messages[].target.email','messages[].target.name','messages[].target.title','messages[].target.provenance'],suppression:['suppressions[].email']} as const;
export type RetentionFinding={code:string;ref:string;contact:string;expiresAt:string|null;status?:string};
type DraftProvenance={email?:{email?:string;source?:string;policy?:SourcePolicy}};
const scopedPolicy=(source:string|undefined,policy:SourcePolicy|undefined)=>policy?.storagePolicy==='ttl_cache_noro_owned'||(!!source&&licenseForProvider(source).accountScopedOnly===true);
const expired=(expiresAt:string|null|undefined,at:number)=>!!expiresAt&&Date.parse(expiresAt)<=at;

// Read-only. Reports, without addresses, every account-scoped contact copy and whether it outlived its cache period.
export function auditContactRetention(state:OutreachState,at=Date.now()){
 const findings:RetentionFinding[]=[],scopedEmails=new Set<string>();
 const leads=state.phase3?.leads??[];let scopedLeads=0;
 for(const l of leads){const p=l.contactProvenance?.email;if(!scopedPolicy(p?.source,p?.policy))continue;const email=l.email??p?.email;if(!email)continue;scopedLeads++;scopedEmails.add(email.toLowerCase());const expiresAt=p?.policy.expiresAt??null;
  if(!expiresAt)findings.push({code:'LEAD_CONTACT_WITHOUT_EXPIRY',ref:l.leadId,contact:contactHash(email),expiresAt});
  else if(expired(expiresAt,at))findings.push({code:'LEAD_CONTACT_EXPIRED_NOT_PURGED',ref:l.leadId,contact:contactHash(email),expiresAt,status:l.status});}
 const scopedMessages=new Map<string,string>();
 for(const m of state.messages){const p=(m.target?.provenance??null) as DraftProvenance|null;if(!scopedPolicy(m.target?.source,p?.email?.policy))continue;const email=(m.recipient||m.target?.email||'').toLowerCase();if(!email)continue;scopedMessages.set(m.id,email);scopedEmails.add(email);const expiresAt=p?.email?.policy?.expiresAt??null;
  if(!expiresAt)findings.push({code:'DRAFT_CONTACT_WITHOUT_EXPIRY',ref:m.id,contact:contactHash(email),expiresAt,status:m.status});
  else if(expired(expiresAt,at))findings.push({code:'DRAFT_RETAINS_EXPIRED_CONTACT',ref:m.id,contact:contactHash(email),expiresAt,status:m.status});}
 for(const ev of state.events){const email=scopedMessages.get(ev.messageId);if(email&&JSON.stringify(ev).toLowerCase().includes(email))findings.push({code:'EVENT_CONTAINS_CONTACT',ref:ev.id,contact:contactHash(email),expiresAt:null});}
 for(const r of state.smartleadReceipts??[]){const hit=[...scopedEmails].find(e=>JSON.stringify(r).toLowerCase().includes(e));if(hit)findings.push({code:'RECEIPT_CONTAINS_CONTACT',ref:r.eventId,contact:contactHash(hit),expiresAt:null});}
 const suppressed=state.suppressions.filter(s=>scopedEmails.has(s.email.toLowerCase()));
 for(const s of suppressed)findings.push({code:'SUPPRESSION_RETAINS_ADDRESS',ref:s.reason,contact:contactHash(s.email),expiresAt:null});
 const count=(code:string)=>findings.filter(f=>f.code===code).length;
 return {at:new Date(at).toISOString(),leads:{total:leads.length,withEmail:leads.filter(l=>!!l.email).length,accountScoped:scopedLeads,expiredNotPurged:count('LEAD_CONTACT_EXPIRED_NOT_PURGED')},messages:{total:state.messages.length,accountScoped:scopedMessages.size,expiredRetained:count('DRAFT_RETAINS_EXPIRED_CONTACT')},events:{total:state.events.length,containingContact:count('EVENT_CONTAINS_CONTACT')},suppressionsRetainingScopedAddress:suppressed.length,findings};
}
