import type {NoroDataStore} from '../../store';
import {resolveRequestId,parseBearer} from '../../http';
import {sameSiteRequest} from '../../billing-origin';
import {LeadPipeline} from './pipeline';
import {listIcps} from '../icp';
import {icpDigest,transitionIcp} from './icp-lifecycle';
import {emptyPhase3} from './types';
import {createLeadDraft} from './draft';
import {businessProfile} from './business-profile';
const leadsEntitled=async(accountId:string)=>Boolean(await (await import('../../billing-repository')).activeLaunchContract(accountId,'leads'));
export async function phase3Http(request:Request,deps:{store:NoroDataStore;pipeline:LeadPipeline;sessionAccount?:string|null;profile?:typeof businessProfile;entitled?:(accountId:string)=>Promise<boolean>}){
 const requestId=resolveRequestId(request.headers.get('x-request-id'));const reply=(status:number,data:unknown)=>Response.json({requestId,data},{status,headers:{'X-Request-Id':requestId,'Cache-Control':'private, no-store'}});let accountId=deps.sessionAccount,actor='session';const authorization=request.headers.get('authorization');let scopes:string[]=['leads:research','leads:approve'];
 if(authorization){const key=await deps.store.findKey(parseBearer(authorization));if(!key||key.revokedAt)return reply(401,{code:'unauthorized'});accountId=key.accountId;actor=key.id;scopes=key.scopes;}
 if(!accountId)return reply(401,{code:'unauthorized'});const account=await deps.store.getAccount(accountId);if(!account)return reply(401,{code:'unauthorized'});if(!scopes.includes('*')&&!scopes.includes('leads:research')&&!scopes.includes('leads.outreach'))return reply(403,{code:'forbidden_scope'});if(account.killSwitch||await deps.store.isKilled('global')||await deps.store.isKilled('outreach'))return reply(423,{code:'paused'});if(!await (deps.entitled??leadsEntitled)(accountId))return reply(402,{code:'trial_required'});if(await deps.store.hitRateLimit('leads-phase3:'+accountId,20))return reply(429,{code:'rate_limited'});
 if(request.method!=='POST')return reply(405,{code:'method_not_allowed'});if(!authorization&&!sameSiteRequest(request))return reply(403,{code:'forbidden_origin'});
 const chunks:Uint8Array[]=[];let size=0;const reader=request.body?.getReader();if(reader)while(true){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>16384){await reader.cancel();return reply(413,{code:'payload_too_large'});}chunks.push(p.value);}
 let input:Record<string,unknown>;try{input=JSON.parse(Buffer.concat(chunks).toString());if(!input||typeof input!=='object'||Array.isArray(input))throw Error();}catch{return reply(400,{code:'invalid_json'});}if('accountId' in input||'companyContext' in input||'provider' in input)return reply(400,{code:'untrusted_context'});
 try{const companyId=String(input.companyId??'');switch(input.action){
  case 'context':return reply(200,await deps.pipeline.source.load(accountId,companyId));
  case 'list':return reply(200,(await deps.pipeline.repository.read(accountId)).phase3?.leads??[]);
  case 'research':{const icp=input.icpId?(await listIcps(deps.store,accountId)).find(i=>i.id===input.icpId):undefined;if(input.icpId&&!icp)return reply(404,{code:'icp_not_found'});const approval=icp?(await deps.pipeline.repository.read(accountId)).phase3?.icps.filter(i=>i.icpId===icp.id).sort((a,b)=>b.version-a.version)[0]:undefined;const roles=icp?.filters.peopleRole?[icp.filters.peopleRole]:[];return reply(200,await deps.pipeline.research(accountId,companyId,roles,approval,icp?icpDigest(icp):'',icp));}
  case 'icp_approve':{if(!scopes.includes('*')&&!scopes.includes('leads:approve'))return reply(403,{code:'forbidden_scope'});const icp=(await listIcps(deps.store,accountId)).find(i=>i.id===input.icpId);if(!icp)return reply(404,{code:'icp_not_found'});return reply(200,await transitionIcp(deps.pipeline.repository,accountId,icp,'APPROVED',{expectedHash:String(input.contentHash??''),actor,confirm:input.confirm===true}));}
  case 'draft':{if(!scopes.includes('*')&&!scopes.includes('leads.outreach'))return reply(403,{code:'forbidden_scope'});if(input.confirm!==true)return reply(400,{code:'explicit_confirmation_required'});const icp=(await listIcps(deps.store,accountId)).find(i=>i.id===input.icpId);if(!icp)return reply(404,{code:'icp_not_found'});return reply(200,await createLeadDraft(deps.store,deps.pipeline.repository,deps.pipeline.source,accountId,String(input.leadId??''),String(input.campaignId??''),icp,String(input.idempotencyKey??'')));}
  case 'suppress':{if(input.confirm!==true)return reply(400,{code:'explicit_confirmation_required'});if(!companyId||!await deps.pipeline.source.load(accountId,companyId))return reply(404,{code:'company_not_found'});await deps.pipeline.repository.transaction(accountId,async s=>{s.phase3??=emptyPhase3();if(!s.suppressions.some(x=>x.email===companyId))s.suppressions.push({email:companyId,campaignId:null,reason:'operator_company_suppression'});for(const l of s.phase3.leads.filter(l=>l.companyId===companyId)){l.status='SUPPRESSED';l.updatedAt=new Date().toISOString();}});return reply(200,{suppressed:true});}
  case 'business_profile':if(typeof input.url!=='string'||input.url.length>2048)return reply(400,{code:'invalid_url'});return reply(200,await (deps.profile??businessProfile)(input.url));
  case 'people':case 'email_verify':case 'smartlead_create':case 'smartlead_import':case 'smartlead_start':case 'smartlead_pause':return reply(403,{status:'BLOCKED',reason:'rights_credentials_or_production_authorization_required; real sending disabled'});
  default:return reply(400,{code:'invalid_action'});
 }}catch(e){const message=e instanceof Error?e.message:'';return reply(message==='company_not_found'?404:400,{code:/digest|approval|confirmation/.test(message)?'approval_required':'phase3_request_blocked'});}
}
