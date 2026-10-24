import {createHash} from 'node:crypto';
import {signalStatus,whyNow} from '../../commerce/intelligence/signals';
import {contentHash} from '../../canonical';
import {OutreachRepository} from '../../outreach/repository';
import {emptyPhase3,type CompanyContext,type EligibilityState,type IcpApproval,type PreparedWhyNow,type QualifiedLead} from './types';
import type {SavedIcp} from '../icp';
import {BlockedPeopleProvider,BlockedEmailProvider,RealEmailVerificationProvider,personAllowed,contactAllowed,accountScopedContactAllowed,type PeopleProvider,type EmailProvider,type EmailVerificationProvider} from './providers';
import type {OutreachState} from '../../outreach/types';
import {enforceContactRetention} from '../../outreach/contact-retention';
// Account-scoped contacts are deleted, not just ignored, once their licensed cache period ends.
// Kept for existing callers; the outreach repository now enforces retention on every read and transaction.
export function purgeExpiredContacts(state:OutreachState,at=Date.now()){return enforceContactRetention(state,at).leadsPurged;}
export function eligibility(c:CompanyContext,accountId:string,at=new Date().toISOString()):EligibilityState{
 if(c.accountId!==accountId)return 'BLOCKED';if(c.suppressed)return 'SUPPRESSED';if(!['REGISTRY_VERIFIED','WEBSITE_CORROBORATED'].includes(c.identity))return 'INSUFFICIENT_COMPANY_IDENTITY';if(!c.identityAuditValid||!c.identityEvidenceIds.length)return 'INSUFFICIENT_EVIDENCE';if(!c.signals.length)return 'NO_ACTIVE_SIGNAL';
 const active=c.signals.filter(s=>s.accountId===accountId&&c.storeIds.includes(s.storeId)&&(s.companyId===null||s.companyId===c.companyId)&&signalStatus(s,at)==='ACTIVE');if(!active.length)return 'STALE_SIGNAL';return active.some(s=>c.validSignalIds.includes(s.signalId))?'ELIGIBLE':'INSUFFICIENT_EVIDENCE';
}
export function preparedWhyNow(c:CompanyContext,accountId:string,at=new Date().toISOString()):PreparedWhyNow[]{if(eligibility(c,accountId,at)!=='ELIGIBLE')return [];return c.signals.filter(s=>s.accountId===accountId&&(s.companyId===null||s.companyId===c.companyId)&&c.storeIds.includes(s.storeId)&&c.validSignalIds.includes(s.signalId)&&signalStatus(s,at)==='ACTIVE').map(s=>{const w=whyNow(s);return {companyId:c.companyId,storeId:s.storeId,signalId:s.signalId,signalType:s.signalType,observedWindow:w.window,preparedFacts:w.facts,evidenceIds:w.evidenceIds,confidence:w.confidence,limitations:[...w.limitations,...c.limitations]};});}
// Optional explanation text cannot add a factual statement: it must be verbatim prepared facts.
export function validateWhyNowExplanation(input:string[],facts:PreparedWhyNow[]){const allowed=new Set(facts.flatMap(f=>f.preparedFacts));if(input.some(s=>!allowed.has(s)))throw Error('unsupported_why_now_claim');return input;}
export function approvedIcp(a:IcpApproval|undefined,hash:string){return !!a&&a.status==='APPROVED'&&a.contentHash===hash&&!!a.approvedAt&&!!a.approvedBy&&a.version>=1;}
export function matchesIcp(icp:SavedIcp|undefined,c:CompanyContext,role:string){if(!icp)return false;const f=icp.filters;const exact=(x:string)=>[c.legalName,c.domain].some(v=>v.toLowerCase()===x.toLowerCase());if(icp.q&&!exact(icp.q)||f.targetCompany&&!exact(f.targetCompany)||f.peopleRole&&f.peopleRole.toLowerCase()!==role.toLowerCase()||f.domainRequired&&!c.domain)return false;return !f.country&&!f.region&&!f.industry&&!f.companyClass&&!f.tickerRequired&&!f.multiSource&&!f.topics;}
export interface CompanySource{load(accountId:string,companyId:string):Promise<CompanyContext|null>}
export class LeadPipeline{
 constructor(readonly repository:OutreachRepository,readonly source:CompanySource,readonly people:PeopleProvider=new BlockedPeopleProvider(),readonly emails:EmailProvider=new BlockedEmailProvider(),readonly verification:EmailVerificationProvider=new RealEmailVerificationProvider()){}
 async research(accountId:string,companyId:string,roles:string[],approval?:IcpApproval,icpHash='',icp?:SavedIcp){
  const c=await this.source.load(accountId,companyId);if(!c||c.accountId!==accountId)throw Error('company_not_found');const state=eligibility(c,accountId),why=preparedWhyNow(c,accountId);const now=new Date().toISOString();const base:QualifiedLead={leadId:'lead:'+createHash('sha256').update(JSON.stringify([accountId,companyId,why.map(w=>w.signalId).sort()])).digest('hex'),accountId,companyId,companyResolutionStatus:c.identity,domain:c.domain,storeIds:c.storeIds,personId:null,personName:null,personTitle:null,email:null,emailVerificationStatus:'UNKNOWN',signalIds:why.map(w=>w.signalId),whyNow:why,companyEvidenceIds:c.identityEvidenceIds,personEvidenceIds:[],signalEvidenceIds:[...new Set(why.flatMap(w=>w.evidenceIds))],confidence:why[0]?.confidence??'LOW',status:state==='SUPPRESSED'?'SUPPRESSED':state==='ELIGIBLE'?'COMPANY_ONLY':'BLOCKED',reality:'REAL',blockers:state==='ELIGIBLE'?[]:[state],createdAt:now,updatedAt:now};
  const transientIds=new Set<string>();const leads:QualifiedLead[]=[];if(state==='ELIGIBLE'){
   const people=(await this.people.findDecisionMakers(c,roles,c.identityEvidenceIds)).filter(p=>personAllowed(p,c,this.people));
   for(const p of people){const lead={...structuredClone(base),leadId:base.leadId+':'+contentHash(p.personId),personId:p.personId,personName:p.fullName,personTitle:p.title,personEvidenceIds:p.evidenceIds,status:'PERSON_FOUND' as QualifiedLead['status'],reality:p.reality};const emails=(await this.emails.discover(p,c)).filter(e=>contactAllowed(e,p,c,this.emails));if(emails.length===1){const e=emails[0];lead.email=e.email;lead.status='CONTACT_FOUND';lead.personEvidenceIds=[...new Set([...p.evidenceIds,...e.evidenceIds])];const v=await this.verification.verify(e);lead.emailVerificationStatus=v.status;lead.contactProvenance={person:p,email:e,verification:v};
    const confirmed=v.status==='VERIFIED'&&v.reality==='REAL'&&e.reality==='REAL'&&this.verification.reality==='REAL'&&!/syntax|fixture/i.test(v.verificationMethod)&&!!v.providerReference&&!!v.evidenceHash&&!!v.verifiedAt&&Number.isFinite(Date.parse(v.verifiedAt));if(confirmed){lead.status='CONTACT_VERIFIED';if(approvedIcp(approval,icpHash)&&matchesIcp(icp,c,p.roleCategory))lead.status='OUTREACH_READY';else lead.blockers.push('APPROVED_MATCHING_ICP_REQUIRED');}else lead.blockers.push('REAL_ACCEPTABLE_VERIFICATION_REQUIRED');
   }else lead.blockers.push(emails.length?'AMBIGUOUS_CONTACT':'PERMITTED_CONTACT_UNAVAILABLE');if(p.reality!=='REAL')lead.blockers.push('FIXTURE_ONLY_NOT_A_REAL_PROSPECT');if(p.storagePolicy!=='reusable_attributed'||emails.some(e=>e.storagePolicy!=='reusable_attributed'&&!(e.reality==='REAL'&&accountScopedContactAllowed(e))))transientIds.add(lead.leadId);leads.push(lead);}
  }
  if(!leads.length){if(state==='ELIGIBLE')base.blockers.push(this.people.reality==='BLOCKED'?'PEOPLE_PROVIDER_BLOCKED':'NO_EVIDENCED_DECISION_MAKER');leads.push(base);}
  // Only REAL records may enter durable customer lead state; fixture people remain in test outputs.
  await this.repository.transaction(accountId,async state=>{
   state.phase3??=emptyPhase3();purgeExpiredContacts(state);
   for(const lead of leads.filter(l=>l.reality==='REAL'&&!transientIds.has(l.leadId))){
    const old=state.phase3.leads.find(l=>l.leadId===lead.leadId);
    if(old)Object.assign(old,lead,{createdAt:old.createdAt});else state.phase3.leads.push(lead);
   }
  });
  return {eligibility:state,leads,whyNow:why,peopleProvider:this.people.reality,emailProvider:this.emails.reality,verificationProvider:this.verification.reality};
 }
}
