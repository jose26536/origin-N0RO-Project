import { safeSourceUrl } from './policy';
import { MissionError, type BusinessCase, type Candidate, type Evidence, type IcpCheck, type SkillResult, type Twin } from './contracts';
import type { SavedIcp } from '../noro-data/leads/icp';
export type SkillContext={tenantId:string;businessCase:BusinessCase;twin:Twin;signal:AbortSignal};
export type SourceReader=(tenantId:string,signal:AbortSignal)=>Promise<SkillResult>;
export type IcpLoader=(tenantId:string,icpId:string)=>Promise<SavedIcp|null>;
const countryCode=(value:string|null)=>!value?null:/^(UK|United Kingdom)$/i.test(value.trim())?'GB':/^[A-Za-z]{2}$/.test(value.trim())?value.trim().toUpperCase():null;
/** Storefront evidence records country and domain only; every other ICP criterion stays UNKNOWN rather than inferred. */
export function icpFit(candidate:Candidate,icp:Pick<SavedIcp,'q'|'filters'>):IcpCheck[]{
 const f=icp.filters,checks:IcpCheck[]=[],observed=countryCode(candidate.country);
 const geo=(criterion:string,expected:string[])=>checks.push({criterion,expected:expected.join(', '),observed:candidate.country,status:!observed?'UNKNOWN':expected.includes(observed)?'MET':'NOT_MET'});
 if(f.country)geo('country',[f.country]);if(f.region)geo('region',f.region);
 if(f.domainRequired)checks.push({criterion:'domainRequired',expected:'required',observed:candidate.domain||null,status:candidate.domain?'MET':'NOT_MET'});
 for(const [criterion,value] of [['industry',f.industry],['companyClass',f.companyClass],['tickerRequired',f.tickerRequired?'required':undefined],['multiSource',f.multiSource?'required':undefined],['topics',f.topics?.join(', ')],['peopleRole',f.peopleRole],['targetCompany',f.targetCompany],['q',icp.q||undefined]] as const)if(value)checks.push({criterion,expected:value,observed:null,status:'UNKNOWN'});
 return checks;
}
const empty=(summary:string):SkillResult=>({summary,evidence:[],candidates:[],limitations:[],method:'DETERMINISTIC',billedExternalCostCents:0});
export function qualify(candidates:Candidate[],evidence:Evidence[],market:Twin['targetMarket']) {
 const contradictory=new Set(evidence.filter(e=>evidence.some(other=>other.id===e.id&&other.contentHash!==e.contentHash)).map(e=>e.id));
 const fresh=new Set(evidence.filter(e=>!contradictory.has(e.id)&&e.status==='SOURCE_RECORDED'&&safeSourceUrl(e.sourceUrl)&&Date.parse(e.observedAt)<=Date.now()&&Date.now()-Date.parse(e.observedAt)<=30*86400000).map(e=>e.id));
 return candidates.filter(c=>c.identityStatus!=='UNRESOLVED'&&c.identityStatus!=='AMBIGUOUS'&&c.evidenceIds.length>0&&c.evidenceIds.every(id=>fresh.has(id))&&(market==='EVIDENCED_STOREFRONTS'||['UK','GB','United Kingdom'].includes(c.country??''))).sort((a,b)=>b.signalCount-a.signalCount||a.domain.localeCompare(b.domain));
}
export function createSkillRunner(read:SourceReader,loadIcp?:IcpLoader){return async(id:string,ctx:SkillContext):Promise<SkillResult>=>{
 ctx.signal.throwIfAborted();const c=ctx.businessCase;
 if(id==='business.context.v1')return {...empty('Authorized Business Twin reviewed. Offer and objectives are customer assertions, not independently verified facts.'),limitations:ctx.twin.facts.filter(f=>f.status==='HYPOTHESIS').map(f=>`Unverified business hypothesis: ${f.statement}`)};
 if(id==='shopify.evidence.v1')return read(ctx.tenantId,ctx.signal);
 if(id==='segment.qualify.v1'){
  const source=c.steps.find(s=>s.id==='sources')?.result;if(!source)throw new MissionError('source_checkpoint_missing');
  let candidates=qualify(source.candidates,source.evidence,c.contract.targetMarket);const limitations=['Qualification is evidence readiness, not buying intent or commercial fit.'];
  if(c.contract.icpId){
   const icp=await loadIcp?.(ctx.tenantId,c.contract.icpId);
   if(!icp)return {...empty('Linked ICP is unavailable to this account; no candidates were qualified.'),evidence:source.evidence,limitations,blocker:'Linked ICP is no longer available to this account; revise the mission with a current ICP.'};
   const fitted=candidates.map(row=>({...row,icpFit:icpFit(row,icp)})),kept=fitted.filter(row=>row.icpFit.every(check=>check.status!=='NOT_MET'));
   const unknown=[...new Set(kept.flatMap(row=>row.icpFit.filter(check=>check.status==='UNKNOWN').map(check=>check.criterion)))];
   limitations.push(`Linked ICP "${icp.name}": ${fitted.length-kept.length} of ${fitted.length} evidence-qualified candidates excluded by recorded country/domain evidence.`,...(unknown.length?[`ICP criteria not evidenced by storefront sources and left unverified: ${unknown.join(', ')}.`]:[]),'ICP fit here narrows research only; outreach drafts still require ICP approval in N0RO Leads.');
   if(fitted.length&&!kept.length)return {...empty('No evidence-qualified candidate meets the linked ICP.'),evidence:source.evidence,limitations,blocker:'No evidence-qualified candidate meets the linked ICP; revise the ICP or import authorized evidence.'};
   candidates=kept;
  }
  return {...empty(candidates.length?`${candidates.length} source-backed storefront candidates; willingness to buy remains unverified.`:'No candidate meets the required evidence and market criteria.'),candidates,evidence:source.evidence,limitations,...(!candidates.length?{blocker:c.contract.targetMarket==='UK'?'UK identity/country evidence missing or stale; provide authorized corroborating UK source records.':'No fresh corroborated tenant-owned storefront evidence.'}:{})};
 }
 if(id==='acquisition.packet.v1'){
  const result=c.steps.find(s=>s.id==='qualify')?.result;if(!result?.candidates.length)throw new MissionError('qualified_shortlist_required');
  return {...empty('Operational acquisition packet prepared from recorded source references. Strategy is a hypothesis requiring customer validation.'),candidates:result.candidates,evidence:result.evidence,packet:{
   offerAssessment:`Customer-described offer: ${ctx.twin.offer}. No customer demand, pricing acceptance or conversion is proven.`,
   segment:{statement:`${c.contract.targetMarket==='UK'?'UK ':''}Shopify operators with corroborated storefront identities; prioritize recorded operational signals, not inferred revenue.`,status:'HYPOTHESIS',validation:['Customer confirms service fit','Independently confirm buyer role and permission','Measure actual responses only after separately authorized outreach']},
   shortlist:result.candidates,strategy:['Review the attached source evidence and its observation date.','Use existing active signals to prioritize manual discovery; signal count is not a calibrated sales score.','Prepare a tailored problem hypothesis for each account; obtain approval before any external communication.',...result.candidates.map(row=>`${row.name} (${row.domain}): ${row.signalCount} recorded active signals${row.signalTypes.length?' ('+row.signalTypes.join(', ')+')':''}, ${row.evidenceIds.length} source references. Review these operational observations against the customer-described offer; fit and buyer intent remain hypotheses.`)],
   plan30Days:[{days:'1–7',action:'Validate offer, source freshness and shortlist with the customer.',measure:'Customer-reviewed accounts and rejected hypotheses',approvalRequired:false},{days:'8–14',action:'Prepare account-specific discovery questions and lawful channel consent checks.',measure:'Reviewed acquisition packets; no messages sent',approvalRequired:false},{days:'15–21',action:'Request separate authorization for a bounded discovery experiment; external execution is unavailable here.',measure:'Approved experiment budget and consent requirements',approvalRequired:true},{days:'22–30',action:'Review actual experiment results if supplied by the customer; revise or stop the strategy.',measure:'Customer-confirmed responses and costs, otherwise UNKNOWN',approvalRequired:true}],
   limitations:[...result.limitations,'No outreach, payments, live crawling or model calls were executed.','Infrastructure cost is unmeasured; external provider charges are zero.','No revenue or time savings are inferred.'],
  }};
 }
 if(id==='outcome.review.v1')return empty('Deliverable is ready for explicit owner review. Verification applies to sourced artifacts, not business results.');
 throw new MissionError('skill_not_registered',403);
};}
