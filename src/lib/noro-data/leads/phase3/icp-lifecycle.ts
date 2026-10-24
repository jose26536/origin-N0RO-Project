import {icpSchema,type SavedIcp} from '../icp';
import {contentHash} from '../../canonical';
import {OutreachRepository} from '../../outreach/repository';
import {emptyPhase3,type IcpApproval} from './types';
export const icpDigest=(i:SavedIcp)=>contentHash(icpSchema.parse({name:i.name,q:i.q,filters:i.filters,ranking:i.ranking,limit:i.limit}));
export async function transitionIcp(repository:OutreachRepository,accountId:string,icp:SavedIcp,status:IcpApproval['status'],opts:{expectedHash:string;actor:string;confirm:boolean}){
 const hash=icpDigest(icp);if(!opts.confirm||hash!==opts.expectedHash||!opts.actor)throw Error('digest_bound_icp_confirmation_required');return repository.transaction(accountId,async state=>{state.phase3??=emptyPhase3();const old=state.phase3.icps.filter(i=>i.icpId===icp.id).sort((a,b)=>b.version-a.version)[0];if(old&&old.contentHash!==hash&&status==='APPROVED')throw Error('changed_icp_requires_new_draft_version');const version=old?old.contentHash===hash?old.version:old.version+1:icp.version??1;const next:IcpApproval={icpId:icp.id,contentHash:hash,version,status,approvedAt:status==='APPROVED'?new Date().toISOString():null,approvedBy:status==='APPROVED'?opts.actor:null};if(old&&old.version===version)Object.assign(old,next);else state.phase3.icps.push(next);return next;});
}
