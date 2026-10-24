import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { CaseLedger } from './ledger';
import { CognitiveEngine } from './cognitive';
import { MissionDirector } from './director';
import { createSkillRunner } from './skills';
import { MissionError, type Actor, type Candidate, type Evidence, type IdentityLink, type IdentityLinker, type ShortlistSink, type SkillResult } from './contracts';
import { normalizeStoreDomain } from '../noro-data/commerce/identity';
import { safeSourceUrl } from './policy';
import { parseSkillResult } from './registry';
export function assertLocalRuntime(env:NodeJS.ProcessEnv=process.env){
 if(env.NORO_AI_NATIVE_LOCAL!=='1'||env.FLY_APP_NAME||env.FLY_MACHINE_ID)throw new MissionError('local_milestone_only',503);
 let url:URL;try{url=new URL(env.DATABASE_URL??'');}catch{throw new MissionError('isolated_database_required',503);}
 if(url.hostname!=='127.0.0.1'||url.port!=='55459'||url.pathname!=='/noro_execution')throw new MissionError('isolated_database_required',503);
 const root=resolve(/*turbopackIgnore: true*/ env.NORO_AI_NATIVE_ROOT??'');if(!root.startsWith('/private/tmp/noro-ai-native/'))throw new MissionError('local_ledger_required',503);
 return root;
}
export const PRODUCTION_LEDGER_ROOT='/data/ai-native';
/** Production caps keep 100+ tenants well inside the shared /data volume. */
export const PRODUCTION_LEDGER_CAPS={segmentBytes:8_000_000,totalBytes:32_000_000,minimumFreeBytes:1_000_000_000};
export type MissionMode='LOCAL'|'PRODUCTION';
/** Production requires an explicit flag, a Fly deployment and the durable /data volume; anything else stays disabled. */
export function missionMode(env:NodeJS.ProcessEnv=process.env):MissionMode|null{
 if(env.NORO_AI_NATIVE_LOCAL==='1')return env.FLY_APP_NAME||env.FLY_MACHINE_ID?null:'LOCAL';
 if(env.NORO_MISSIONS_ENABLED==='1'&&env.FLY_APP_NAME&&env.NORO_DATA_ROOT==='/data')return 'PRODUCTION';
 return null;
}
export function assertMissionRuntime(env:NodeJS.ProcessEnv=process.env):{mode:MissionMode;root:string}{
 const mode=missionMode(env);
 if(mode==='LOCAL')return {mode,root:assertLocalRuntime(env)};
 if(mode==='PRODUCTION')return {mode,root:PRODUCTION_LEDGER_ROOT};
 throw new MissionError('missions_disabled',503);
}
/** Same-origin browser writes only: a session cookie alone never authorizes a mission command. */
export function originAllowed(mode:MissionMode,headers:Headers){
 const host=headers.get('host'),origin=headers.get('origin');if(!host||!origin)return false;
 if(mode==='LOCAL')return ['127.0.0.1:3252','localhost:3252'].includes(host)&&origin===`http://${host}`;
 const site=headers.get('sec-fetch-site');return origin===`https://${host}`&&(!site||site==='same-origin');
}
export async function assertStorageHeadroom(root:string,minimum=PRODUCTION_LEDGER_CAPS.minimumFreeBytes,read=async(path:string)=>{const {statfs}=await import('node:fs/promises');return statfs(path);}){
 const s=await read(root.split('/').slice(0,2).join('/')||'/');if(s.bavail*s.bsize<minimum)throw new MissionError('storage_low',503);
}
type ListStore=Pick<import('../noro-data/store').NoroDataStore,'listSavedLists'|'createSavedList'|'addSavedListItem'>;
/** Saves an approved shortlist as storefront research records. Contacts are never created here, so nothing becomes sendable. */
export function createLeadsShortlistSink(store:ListStore,owner:string,entitled:(tenantId:string)=>Promise<boolean>,serialize:<T>(tenantId:string,fn:()=>Promise<T>)=>Promise<T>):ShortlistSink{
 return async(tenantId,c,shortlist)=>{
  if(tenantId!==owner)throw new MissionError('tenant_denied',403);if(!await entitled(tenantId))throw new MissionError('leads_entitlement_required',402);
  const evidence=new Map(c.steps.flatMap(s=>s.result?.evidence??[]).map(e=>[e.id,e])),name=`Mission ${c.id.slice(0,8)}: ${c.contract.objective}`.slice(0,80);
  const rows=[...new Map(shortlist.map(r=>[`storefront:${r.domain}`,r])).entries()];
  return serialize(tenantId,async()=>{
   const current=await store.listSavedLists(tenantId,'leads');
   const list=current.find(l=>l.items.some(i=>i.payload.missionId===c.id))??current.find(l=>l.name===name&&!l.items.length)??await store.createSavedList(tenantId,name,'leads');
   for(const [entityId,r] of rows){if(list.items.some(i=>i.entityId===entityId&&i.payload.missionId===c.id))continue;
    await store.addSavedListItem(tenantId,list.id,{kind:'company',entityId,payload:{name:r.name,domain:r.domain,country:r.country,identityStatus:r.identityStatus,signalCount:r.signalCount,signalTypes:r.signalTypes,icpFit:r.icpFit??null,evidence:r.evidenceIds.flatMap(id=>{const e=evidence.get(id);return e?[{id:e.id,sourceUrl:e.sourceUrl,observedAt:e.observedAt,contentHash:e.contentHash,status:e.status}]:[];}),limitations:[...r.limitations,'Saved from an owner-approved N0RO mission. Storefront identity only: no contact discovered, nothing sent.'],missionId:c.id,missionIcpId:c.contract.icpId??null,source:'N0RO_MISSION_SHORTLIST'}});}
   const stored=(await store.listSavedLists(tenantId,'leads')).find(l=>l.id===list.id);
   return {listId:list.id,listName:list.name,entityIds:rows.map(([entityId])=>entityId),verifiedIds:(stored?.items??[]).filter(i=>i.payload.missionId===c.id).map(i=>i.entityId)};
  });
 };
}
type CompanyLoader=Pick<import('../noro-data/leads/phase3/pipeline').CompanySource,'load'>;
type DraftPath=Exclude<IdentityLink['draftPath'],null|{error:string}>;
export type IdentityReads={stores(tenantId:string,domain:string):Promise<{id:string}[]>;latestResolution(tenantId:string,storeId:string):Promise<Record<string,unknown>|null>};
export function prismaIdentityReads(db:import('@prisma/client').PrismaClient):IdentityReads{
 return {
  stores:(accountId,domain)=>db.noroDataCommerceStore.findMany({where:{accountId,OR:[{canonicalDomain:domain},{domain}]},select:{id:true}}),
  latestResolution:async(accountId,storeId)=>{const row=await db.noroDataCommerceAssessment.findFirst({where:{accountId,storeId,kind:'COMPANY_RESOLUTION'},orderBy:{observedAt:'desc'},select:{payload:true}});return row?.payload&&typeof row.payload==='object'&&!Array.isArray(row.payload)?row.payload as Record<string,unknown>:null;},
 };
}
/** Links saved mission storefronts to canonical companies only through the audited Commerce resolution. Names are never compared. */
export function createIdentityLinker(store:ListStore,owner:string,entitled:(tenantId:string)=>Promise<boolean>,serialize:<T>(tenantId:string,fn:()=>Promise<T>)=>Promise<T>,reads:IdentityReads,companies:CompanyLoader,research:(tenantId:string,companyId:string,icpId:string|null)=>Promise<DraftPath>):IdentityLinker{
 return async(tenantId,c,handoff)=>{
  if(tenantId!==owner)throw new MissionError('tenant_denied',403);if(!await entitled(tenantId))throw new MissionError('leads_entitlement_required',402);
  const list=(await store.listSavedLists(tenantId,'leads')).find(l=>l.id===handoff.listId);if(!list)throw new MissionError('handoff_list_missing');
  const items=list.items.filter(i=>i.payload.missionId===c.id&&handoff.entityIds.includes(i.entityId));if(!items.length)throw new MissionError('handoff_list_empty');
  const links:IdentityLink[]=[];
  for(const item of items){
   const domain=typeof item.payload.domain==='string'?normalizeStoreDomain(item.payload.domain):'';
   const link:IdentityLink={entityId:item.entityId,domain,status:'UNRESOLVED',reason:'invalid_storefront_domain',storeIds:[],companyId:null,legalName:null,identity:null,identityEvidenceIds:[],listItemId:null,draftPath:null};links.push(link);
   if(!domain||item.entityId!==`storefront:${domain}`)continue;
   const stores=await reads.stores(tenantId,domain);link.storeIds=stores.map(s=>s.id);if(!stores.length){link.reason='store_not_found';continue;}
   const resolutions=await Promise.all(stores.map(s=>reads.latestResolution(tenantId,s.id)));
   const companyIds=new Set(resolutions.flatMap(r=>r?.status==='RESOLVED'&&typeof r.companyId==='string'&&r.companyId?[r.companyId]:[]));
   if(resolutions.some(r=>r?.status==='AMBIGUOUS')){link.status='AMBIGUOUS';link.reason='conflicting_operator_declarations';continue;}
   if(companyIds.size>1){link.status='AMBIGUOUS';link.reason='stores_resolve_to_different_companies';continue;}
   if(!companyIds.size){link.reason=resolutions.every(r=>!r)?'no_company_resolution':resolutions.some(r=>r?.status==='RESOLVED')?'resolved_without_canonical_company':'insufficient_corroboration';continue;}
   const companyId=[...companyIds][0],ctx=await companies.load(tenantId,companyId);
   if(!ctx||ctx.accountId!==tenantId||ctx.companyId!==companyId||!ctx.identityAuditValid||!stores.some(s=>ctx.storeIds.includes(s.id))){link.reason='identity_audit_failed';continue;}
   Object.assign(link,{status:'RESOLVED',reason:'audited_commerce_resolution',companyId,legalName:ctx.legalName,identity:ctx.identity,identityEvidenceIds:ctx.identityEvidenceIds});
  }
  const resolved=links.filter(l=>l.status==='RESOLVED');
  if(resolved.length)await serialize(tenantId,async()=>{
   const current=(await store.listSavedLists(tenantId,'leads')).find(l=>l.id===list.id);if(!current)throw new MissionError('handoff_list_missing');
   for(const companyId of new Set(resolved.map(l=>l.companyId!))){
    if(current.items.some(i=>i.entityId===companyId||i.payload.companyId===companyId))continue;
    const group=resolved.filter(l=>l.companyId===companyId),sources=items.filter(i=>group.some(l=>l.entityId===i.entityId)),first=group[0];
    await store.addSavedListItem(tenantId,list.id,{kind:'company',entityId:companyId,payload:{companyId,name:first.legalName,legalName:first.legalName,identityStatus:first.identity,identityEvidenceIds:first.identityEvidenceIds,storefronts:group.map(l=>({entityId:l.entityId,domain:l.domain,storeIds:l.storeIds})),domain:first.domain,icpFit:sources[0]?.payload.icpFit??null,evidence:sources.flatMap(i=>Array.isArray(i.payload.evidence)?i.payload.evidence:[]),limitations:['Canonical company linked from an audited Commerce resolution of the storefront domain; corporate registry not verified unless the identity says REGISTRY_VERIFIED.','No contact discovered by this link. Drafts still require a real verified contact and an approved matching ICP in N0RO Leads.'],linkedMissionId:c.id,missionIcpId:c.contract.icpId??null,source:'N0RO_MISSION_IDENTITY_LINK'}});
   }
  });
  const stored=(await store.listSavedLists(tenantId,'leads')).find(l=>l.id===list.id);
  for(const link of resolved){link.listItemId=stored?.items.find(i=>i.entityId===link.companyId||i.payload.companyId===link.companyId)?.id??null;if(!link.listItemId)throw new MissionError('identity_link_unverified');}
  for(const companyId of new Set(resolved.map(l=>l.companyId!))){
   let path:IdentityLink['draftPath'];try{path=await research(tenantId,companyId,c.contract.icpId??null);}catch(e){path={error:e instanceof Error?e.message.slice(0,120):'research_failed'};}
   for(const link of resolved)if(link.companyId===companyId)link.draftPath=path;
  }
  return links;
 };
}
export async function runtime(){
 const {mode,root}=assertMissionRuntime();
 const [{prisma},{getStore},{requireAccount},{launchQuotaContext,withLaunchQuota},{readShopifyDiscovery},{companyLeadsContext}]=await Promise.all([
  import('../db'),import('../noro-data/store'),import('../noro-data/console-session'),import('../noro-data/launch-quota'),import('../noro-data/commerce/lead-discovery'),import('../noro-data/commerce/intelligence/leads-context'),
 ]);
 const account=await requireAccount();if(!account)throw new MissionError('authentication_required',401);if(account.killSwitch)throw new MissionError('account_disabled',403);
 // Existing N0RO account sessions represent account owners; team/seat delegation is not invented.
 const actor:Actor={tenantId:account.id,role:'OWNER'},store=getStore(),ledger=mode==='PRODUCTION'?new CaseLedger(root,PRODUCTION_LEDGER_CAPS.segmentBytes,{maximumTotalBytes:PRODUCTION_LEDGER_CAPS.totalBytes}):new CaseLedger(root);
 if(mode==='PRODUCTION'&&(await launchQuotaContext(actor.tenantId,'leads')).limit===0)throw new MissionError('leads_plan_required',402);
 const runner=createSkillRunner(async(tenantId,signal)=>{
  if(tenantId!==actor.tenantId)throw new MissionError('tenant_denied',403);signal.throwIfAborted();
  const quota=await launchQuotaContext(tenantId,'leads');if(quota.limit===0)throw new MissionError('leads_entitlement_required',402);
  const wrapped=await withLaunchQuota(store,quota,async()=>{
   const found=await readShopifyDiscovery(prisma,tenantId,new URLSearchParams({limit:'10',sort:'activity'}));
   const evidence:Evidence[]=[],candidates:Candidate[]=[],limitations=['Stored evidence only. No live crawl or contacts enrichment.'];
   for(const item of found.items){
    signal.throwIfAborted();const full=await readShopifyDiscovery(prisma,tenantId,new URLSearchParams({storeId:item.id,limit:'1'}));
    const company=item.companyId?await companyLeadsContext(prisma,tenantId,item.companyId):null;
    const ids:string[]=[];
    for(const e of full.profile?.evidence??[]){
     const sourceUrl=safeSourceUrl(e.sourceUrl);if(!sourceUrl)continue;
     // Independently bind recorded metadata to the actual scoped source bytes, not just a stored digest string.
     const row=e.kind==='COMPANY_SOURCE'?await prisma.noroDataCommerceDiscoveryEvidence.findFirst({where:{accountId:tenantId,storeId:item.id,id:e.id},select:{body:true,contentHash:true}}):await prisma.noroDataCommerceEvidence.findFirst({where:{accountId:tenantId,storeId:item.id,id:e.id},select:{body:true,contentHash:true}});
     if(!row||createHash('sha256').update(row.body).digest('hex')!==e.contentHash||row.contentHash!==e.contentHash){limitations.push('Broken source hash; source excluded.');continue;}
     const date=Date.parse(e.observedAt);if(!Number.isFinite(date)||date>Date.now())continue;
     ids.push(e.id);evidence.push({id:e.id,sourceUrl,observedAt:e.observedAt,contentHash:e.contentHash,claim:`Recorded ${e.kind==='COMPANY_SOURCE'?'website identity':'operational signal'} evidence for ${item.domain}; not proof of purchase intent.`,status:Date.now()-date>30*86400000?'STALE':'SOURCE_RECORDED',trust:'UNTRUSTED_DATA'});
    }
    // Contradictory source country values make the existing context return null. Never infer UK from a domain suffix.
    candidates.push({name:item.name,domain:item.canonicalDomain??item.domain,country:company?.country??null,identityStatus:item.identityStatus,evidenceIds:ids,signalCount:item.signals.length,signalTypes:[...new Set(item.signals.map(s=>s.signalType))],limitations:item.limitations});
   }
   signal.throwIfAborted();const result:SkillResult={summary:`Inspected ${found.items.length} account-owned storefronts and ${evidence.length} hash-verified source records.`,candidates,evidence,limitations,method:'EXISTING_NORO_READ',billedExternalCostCents:0,...(!found.items.length?{blocker:'No published tenant-owned Shopify corpus; authorized local source import required.'}:{})};
   return {ok:true,result:parseSkillResult(result)};
  });
  if(!wrapped)throw new MissionError('leads_quota_exhausted',402);return wrapped.result;
 },async(tenantId,icpId)=>{
  if(tenantId!==actor.tenantId)throw new MissionError('tenant_denied',403);
  const {listIcps}=await import('../noro-data/leads/icp');return (await listIcps(store,tenantId)).find(icp=>icp.id===icpId)??null;
 });
 const [{serializeLeadWrite,listIcps},{OutreachRepository},{DatabaseCompanySource},{LeadPipeline},{OwnedPublicPeopleProvider},{icpDigest},{hunterProvidersFromEnv}]=await Promise.all([
  import('../noro-data/leads/icp'),import('../noro-data/outreach/repository'),import('../noro-data/leads/phase3/company'),import('../noro-data/leads/phase3/pipeline'),import('../noro-data/leads/phase3/owned-people'),import('../noro-data/leads/phase3/icp-lifecycle'),import('../noro-data/leads/phase3/hunter'),
 ]);
 const entitled=async(tenantId:string)=>(await launchQuotaContext(tenantId,'leads')).limit>0;
 // Same provider wiring as the Leads pipeline route. Hunter stays off unless enabled, keyed, capped and its terms are recorded.
 const hunter=hunterProvidersFromEnv(),repository=new OutreachRepository(),companies=new DatabaseCompanySource(prisma,repository),pipeline=new LeadPipeline(repository,companies,new OwnedPublicPeopleProvider(prisma),hunter.emails,hunter.verification);
 const linker=createIdentityLinker(store,actor.tenantId,entitled,serializeLeadWrite,prismaIdentityReads(prisma),companies,async(tenantId,companyId,icpId)=>{
  const icp=icpId?(await listIcps(store,tenantId)).find(i=>i.id===icpId):undefined;const approval=icp?(await repository.read(tenantId)).phase3?.icps.filter(i=>i.icpId===icp.id).sort((a,b)=>b.version-a.version)[0]:undefined;
  const r=await pipeline.research(tenantId,companyId,icp?.filters.peopleRole?[icp.filters.peopleRole]:[],approval,icp?icpDigest(icp):'',icp);
  return {eligibility:r.eligibility,peopleProvider:r.peopleProvider,emailProvider:r.emailProvider,verificationProvider:r.verificationProvider,leads:r.leads.filter(l=>l.reality==='REAL').map(l=>({leadId:l.leadId,status:l.status,blockers:l.blockers}))};
 });
 const director=new MissionDirector(ledger,runner,createLeadsShortlistSink(store,actor.tenantId,entitled,serializeLeadWrite),linker);const entitlement=await launchQuotaContext(actor.tenantId,'leads');
 return {mode,root,actor,ledger,director,cognitive:new CognitiveEngine(ledger,director,entitlement.limit>0),store};
}
