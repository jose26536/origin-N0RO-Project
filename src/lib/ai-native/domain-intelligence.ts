import { digest } from './ledger';
import { time, type BusinessCase, type Candidate } from './contracts';
import type { Diagnosis, DomainClaim, Observation } from './cognitive-contracts';
/** Commerce acquisition knowledge: country/operator/source readiness are distinct from offer fit and buyer intent. */
export const domainKnowledge={version:'commerce-acquisition.v1',fields:['country','operator','offer_fit'],identityRule:'canonical storefront domain; never merge different domains by similar names',freshnessDays:30,questions:['country conflict','uncorroborated operator','offer fit not validated'],forbiddenConclusions:['buying intent from activity','legal identity from website corroboration','ROI from shortlist']} as const;
const canonical=(v:string)=>v.trim().toLowerCase().replace(/^www\./,'');
const country=(v:string)=>/^(GB|UK|United Kingdom)$/i.test(v)?'GB':v.toUpperCase();
export function diagnose(c:BusinessCase,observations:Observation[],now=Date.now()):Diagnosis{
 const result=c.steps.find(s=>s.id==='sources')?.result,all=result?.evidence??[],conflictingIds=new Set(all.filter(e=>all.some(other=>other.id===e.id&&(other.contentHash!==e.contentHash||other.sourceUrl!==e.sourceUrl))).map(e=>e.id)),fresh=all.filter(e=>!conflictingIds.has(e.id)&&e.status==='SOURCE_RECORDED'&&Date.parse(e.observedAt)<=now&&now-Date.parse(e.observedAt)<=30*86400000),ids=new Set(fresh.map(e=>e.id));
 const claims:DomainClaim[]=[],contradictions:Diagnosis['contradictions']=[],questions:Diagnosis['questions']=[];
 const groups=new Map<string,Candidate[]>();
 for(const item of result?.candidates??[]){const key=canonical(item.domain);groups.set(key,[...(groups.get(key)??[]),item]);}
 for(const [entity,items] of groups){
  const valid=items.flatMap(x=>x.evidenceIds.filter(id=>ids.has(id)));
  for(const item of items){if(item.country&&valid.length)claims.push({id:digest([entity,'country',item.country]),entity,field:'country',value:country(item.country),kind:'SOURCE_RECORDED',evidenceIds:item.evidenceIds.filter(id=>ids.has(id))});if(['WEBSITE_CORROBORATED','REGISTRY_VERIFIED'].includes(item.identityStatus)&&item.evidenceIds.some(id=>ids.has(id)))claims.push({id:digest([entity,'operator',item.identityStatus]),entity,field:'operator',value:item.identityStatus,kind:'SOURCE_RECORDED',evidenceIds:item.evidenceIds.filter(id=>ids.has(id))});}
  if(!valid.length)questions.push({id:digest([entity,'fresh']),entity,question:'Provide fresh authorized source evidence; stale or missing records cannot support qualification.',required:true});
  if(!claims.some(x=>x.entity===entity&&x.field==='country'))questions.push({id:digest([entity,'country']),entity,question:'Which original source establishes the operating country? Domain suffixes are insufficient.',required:true});
  if(!claims.some(x=>x.entity===entity&&x.field==='operator'))questions.push({id:digest([entity,'operator']),entity,question:'Which original source corroborates the storefront operator?',required:true});
  questions.push({id:digest([entity,'fit']),entity,question:'What authorized customer research supports this account’s need for your offer?',required:false});
 }
 for(const o of observations){const entity=canonical(o.domain);claims.push({id:digest(o),entity,field:o.field,value:o.field==='country'?country(o.value):o.value,kind:'CUSTOMER_ASSERTED',evidenceIds:[]});}
 for(const entity of groups.keys())for(const field of ['country','operator','offer_fit']){
  const entries=claims.filter(x=>x.entity===entity&&x.field===field);
  if(new Set(entries.map(x=>x.value.toLowerCase())).size>1){contradictions.push({entity,field,claimIds:entries.map(x=>x.id),reason:'Incompatible recorded or customer-asserted values; no automatic winner.'});questions.push({id:digest([entity,field,'conflict']),entity,question:`Resolve the ${field} conflict with authorized primary evidence; explain whether records describe different entities or dates.`,required:true});}
 }
 const sourceClaims=claims.filter(x=>x.kind==='SOURCE_RECORDED'),conflictIds=new Set(contradictions.flatMap(x=>x.claimIds)),uk=sourceClaims.filter(x=>x.field==='country'&&x.value==='GB'&&!conflictIds.has(x.id));
 const hypotheses:Diagnosis['hypotheses']=[{rank:1,statement:uk.length?'UK storefronts with corroborated identity are a source-ready research segment, pending offer-fit validation.':'Country or identity ambiguity prevents a defensible UK shortlist.',confidence:uk.length?'MEDIUM':'LOW',support:uk.map(x=>x.id),against:contradictions.flatMap(x=>x.claimIds),status:'HYPOTHESIS'},{rank:2,statement:'Recorded storefront activity may reflect routine merchandising rather than acquisition demand.',confidence:'LOW',support:sourceClaims.filter(x=>x.field==='operator').map(x=>x.id),against:[],status:'HYPOTHESIS'}];
 return {version:domainKnowledge.version,at:time(),claims,contradictions,questions,hypotheses,recommendations:[{action:contradictions.length?'Resolve incompatible evidence before targeting; hand the full claim set to a commerce analyst.':'Review the source-ready account with a commerce analyst and validate offer fit before any acquisition action.',evidenceIds:[...new Set(sourceClaims.flatMap(x=>x.evidenceIds))],approvalRequired:true}],handoff:{status:'OPEN',specialist:'COMMERCE_ANALYST',reason:contradictions.length?'Contradictory evidence requires human resolution.':'Offer fit and buying intent remain unvalidated.',feedback:null},limitations:['Rule-based diagnostic analysis; no model reasoning claimed.','Country/operator context is derived from existing N0RO source resolution; references establish provenance, not legal certification.','Customer follow-up answers remain assertions, not independently verified facts.','No outreach or external enrichment.']};
}
