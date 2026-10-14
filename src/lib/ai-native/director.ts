import { randomUUID } from 'node:crypto';
import { CaseLedger, digest } from './ledger';
import { assertTool, permission, transition } from './policy';
import { parseSkillResult, skillById } from './registry';
import { contractSchema, planEditSchema, MissionError, time, type Actor, type BusinessCase, type IdentityLink, type IdentityLinker, type OutcomeContract, type ShortlistSink, type SkillResult, type Step } from './contracts';
import type { SkillContext } from './skills';
export type Runner=(id:string,context:SkillContext)=>Promise<SkillResult>;
const plan=():Step[]=>[
 ['context','Review business context','business.context.v1',[]],['sources','Inspect authorized Shopify evidence','shopify.evidence.v1',['context']],['qualify','Evaluate market and evidence readiness','segment.qualify.v1',['sources']],['packet','Prepare acquisition strategy and 30-day plan','acquisition.packet.v1',['qualify']],['review','Prepare owner handoff','outcome.review.v1',['packet']],
].map(([id,title,skillId,dependsOn])=>({id:id as string,title:title as string,skillId:skillId as string,dependsOn:dependsOn as string[],state:'PENDING',attempts:0,runId:null,startedAt:null,result:null,durationMs:0,error:null}));
const fingerprint=(c:BusinessCase)=>digest({contract:c.contract,twinHash:c.twinHash,plan:c.steps.map(s=>({id:s.id,title:s.title,skillId:s.skillId,dependsOn:s.dependsOn}))});
const deliverableDigest=(c:BusinessCase)=>digest(c.steps.map(s=>({id:s.id,result:s.result})));
export class MissionDirector {
 constructor(readonly ledger:CaseLedger,private run:Runner,private sink?:ShortlistSink,private linker?:IdentityLinker){}
 private find(cases:BusinessCase[],id:string,revision:number){const c=cases.find(c=>c.id===id);if(!c)throw new MissionError('case_not_found',404);if(c.revision!==revision)throw new MissionError('revision_conflict');return c;}
 private touch(c:BusinessCase){c.revision++;c.updatedAt=time();}
 async create(actor:Actor,input:unknown){permission(actor,'write');const supplied=contractSchema.parse(input);if(/\b(send|charge|deploy|delete|scrape|shell)\b/i.test(supplied.objective))throw new MissionError('unsupported_mission_external_action',403);const twin=await this.ledger.twin(actor);if(/\bUK\b|United Kingdom/i.test(supplied.objective)&&twin?.targetMarket!=='UK')throw new MissionError('uk_context_required');if(!twin?.company||!twin.offer||!twin.objectives.length||!twin.capabilities.includes('shopify.read'))throw new MissionError('business_context_incomplete');
  const contract:OutcomeContract={...supplied,targetMarket:twin.targetMarket,allowedTools:['shopify.read'],forbiddenActions:['outreach','payments','deletion','production_changes','shell','arbitrary_browser','external_model_calls'],approvalRequirements:['owner_approves_exact_plan','owner_reviews_deliverable'],stopConditions:['budget_exhaustion','missing_evidence','permission_denied','stale_business_context','tool_failure']};
  const c:BusinessCase={id:randomUUID(),revision:1,twinRevision:twin.revision,twinHash:digest(twin),state:'DRAFT',paused:false,contract,steps:[],decisions:[],costCents:0,actions:0,createdAt:time(),updatedAt:time(),blocker:null,customerValue:null};
  return this.ledger.mutate(actor,'CASE_CREATED',c.id,'Outcome contract saved; business results are not promised.',s=>{s.cases.push(c);return c;});
 }
 async plan(actor:Actor,id:string,revision:number){return this.ledger.mutate(actor,'PLAN_CREATED',id,'Five bounded steps; no recursive agent execution.',s=>{const c=this.find(s.cases,id,revision);if(c.state!=='DRAFT')throw new MissionError('plan_already_created');c.steps=plan();transition(c,'PLANNED');this.touch(c);return c;});}
 async edit(actor:Actor,id:string,revision:number,input:unknown){const changes=planEditSchema.parse(input);return this.ledger.mutate(actor,'PLAN_EDITED',id,'Plan labels updated; skill bindings/dependencies cannot be supplied by prompts.',s=>{const c=this.find(s.cases,id,revision);if(!['PLANNED','WAITING_FOR_APPROVAL'].includes(c.state)||c.actions)throw new MissionError('plan_locked');if(new Set(changes.map(x=>x.id)).size!==5)throw new MissionError('invalid_plan');for(const change of changes)c.steps.find(s=>s.id===change.id)!.title=change.title;c.decisions.forEach(d=>{if(d.status==='PENDING')d.status='REJECTED';});c.decisions.push({id:randomUUID(),kind:'PLAN',digest:fingerprint(c),status:'PENDING',reason:'Approve revised bounded read-only plan.',decidedAt:null});transition(c,'WAITING_FOR_APPROVAL');this.touch(c);return c;});}
 async replan(actor:Actor,id:string,revision:number,input:unknown){permission(actor,'write');const supplied=contractSchema.parse(input),twin=await this.ledger.twin(actor);if(!twin?.capabilities.includes('shopify.read'))throw new MissionError('business_context_incomplete');if(/\b(send|charge|deploy|delete|scrape|shell)\b/i.test(supplied.objective))throw new MissionError('unsupported_mission_external_action',403);if(/\bUK\b|United Kingdom/i.test(supplied.objective)&&twin.targetMarket!=='UK')throw new MissionError('uk_context_required');
  return this.ledger.mutate(actor,'CASE_REPLANNED',id,'Previous plan/results archived; revised outcome contract requires fresh owner approval.',s=>{const c=this.find(s.cases,id,revision);if(!['BLOCKED','FAILED'].includes(c.state))throw new MissionError('replan_unavailable');if((c.previousPlans?.length??0)>=5)throw new MissionError('replan_limit');if(supplied.maxActions<=c.actions||supplied.budgetCents<c.costCents)throw new MissionError('replan_budget_exhausted');c.previousPlans??=[];c.previousPlans.push({contract:structuredClone(c.contract),steps:structuredClone(c.steps),archivedAt:time()});c.contract={...c.contract,...supplied,targetMarket:twin.targetMarket};c.twinRevision=twin.revision;c.twinHash=digest(twin);c.steps=plan();c.paused=false;c.blocker=null;c.decisions.forEach(d=>{if(d.status==='PENDING'){d.status='REJECTED';d.reason='Superseded by a revised contract; no authorization carried forward.';}});transition(c,'PLANNED');this.touch(c);return c;});
 }
 async requestApproval(actor:Actor,id:string,revision:number){return this.ledger.mutate(actor,'APPROVAL_REQUESTED',id,'Exact plan and business-context fingerprint bound to decision.',s=>{const c=this.find(s.cases,id,revision);if(c.state!=='PLANNED')throw new MissionError('approval_not_available');c.decisions.push({id:randomUUID(),kind:'PLAN',digest:fingerprint(c),status:'PENDING',reason:'Authorize this read-only plan. External actions remain unavailable.',decidedAt:null});transition(c,'WAITING_FOR_APPROVAL');this.touch(c);return c;});}
 async decide(actor:Actor,id:string,revision:number,decisionId:string,approved:boolean,reason:string){permission(actor,'approve');if(!reason.trim()||reason.length>1000)throw new MissionError('decision_reason_required',400);
  return this.ledger.mutate(actor,approved?'APPROVAL_GRANTED':'APPROVAL_REJECTED',id,'Owner recorded a scoped decision.',s=>{const c=this.find(s.cases,id,revision);const d=c.decisions.find(d=>d.id===decisionId);if(c.state!=='WAITING_FOR_APPROVAL'||!d||d.status!=='PENDING')throw new MissionError('decision_unavailable');if(d.digest!==(d.kind==='PLAN'?fingerprint(c):deliverableDigest(c)))throw new MissionError('approval_stale');d.status=approved?'APPROVED':'REJECTED';d.reason=reason;d.decidedAt=time();transition(c,!approved?'BLOCKED':d.kind==='PLAN'?'RUNNING':'COMPLETED');c.blocker=approved?null:'Owner rejected the proposed action; revise the case or cancel.';this.touch(c);return c;});
 }
 async execute(actor:Actor,id:string,revision:number){permission(actor,'write');const twin=await this.ledger.twin(actor);if(!twin)throw new MissionError('business_context_missing');
  const reservation=await this.ledger.mutate(actor,'STEP_RESERVED',id,'One registered step reserved with durable idempotency identity.',s=>{
   const c=this.find(s.cases,id,revision);if(c.state!=='RUNNING'||c.paused)throw new MissionError('case_not_running');
   if(c.twinHash!==digest(twin)){transition(c,'BLOCKED');c.blocker='Business Twin changed; create a new contract and plan approval.';this.touch(c);return {c,step:null};}
   if(!c.decisions.some(d=>d.kind==='PLAN'&&d.status==='APPROVED'&&d.digest===fingerprint(c)))throw new MissionError('plan_approval_required',403);
   if(c.steps.some(s=>s.state==='RUNNING'))throw new MissionError('step_in_flight');
   const step=c.steps.find(s=>s.state==='PENDING'&&s.dependsOn.every(id=>c.steps.find(s=>s.id===id)?.state==='DONE'));
   if(!step)throw new MissionError('no_executable_step');const skill=skillById(step.skillId);if(!skill)throw new MissionError('skill_not_registered',403);
   try{assertTool(c,skill);}catch(e){transition(c,'BLOCKED');c.blocker=e instanceof MissionError?e.code:'policy_denied';this.touch(c);return {c,step:null};}
   if(step.attempts>=skill.maxAttempts)throw new MissionError('retry_limit');step.attempts++;step.state='RUNNING';step.runId=randomUUID();step.startedAt=time();c.actions++;this.touch(c);return {c,step};
  });
  if(!reservation.step)return reservation.c;
  const step=reservation.step,skill=skillById(step.skillId)!,controller=new AbortController();const start=performance.now();let timer:ReturnType<typeof setTimeout>|undefined,result:SkillResult|null=null,error:string|null=null;
  try{result=parseSkillResult(await Promise.race([this.run(step.skillId,{tenantId:actor.tenantId,businessCase:reservation.c,twin,signal:controller.signal}),new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new MissionError('tool_timeout'));},skill.timeoutMs);})]));if(result.billedExternalCostCents>skill.maximumCostCents)throw new MissionError('unexpected_tool_cost');}
  catch(e){error=e instanceof MissionError?e.code:'tool_failed';result=null;}finally{if(timer)clearTimeout(timer);}
  return this.ledger.mutate(actor,error?'STEP_FAILED':'STEP_FINISHED',id,error??'Registered step returned a validated result.',s=>{
   const c=s.cases.find(c=>c.id===id)!;const current=c.steps.find(s=>s.id===step.id)!;
   // Cancel/resume changes invalidate late tool completion. Read-only tools are safe to abandon.
   if(c.state==='CANCELLED'||current.runId!==step.runId||current.state!=='RUNNING')return c;
   current.durationMs=Math.round(performance.now()-start);current.result=result;current.error=error;current.state=error?'FAILED':'DONE';current.runId=null;
   c.costCents+=result?.billedExternalCostCents??0;
   if(error){transition(c,'FAILED');c.blocker=error;}
   else if(result?.blocker){transition(c,'BLOCKED');c.blocker=result.blocker;}
   else if(c.steps.every(s=>s.state==='DONE')){c.decisions.push({id:randomUUID(),kind:'DELIVERABLE',digest:deliverableDigest(c),status:'PENDING',reason:'Review source-backed artifacts. Business outcomes and ROI remain unverified.',decidedAt:null});transition(c,'WAITING_FOR_APPROVAL');}
   this.touch(c);return c;
  });
 }
 async control(actor:Actor,id:string,revision:number,action:'pause'|'resume'|'cancel'){
  return this.ledger.mutate(actor,action.toUpperCase(),id,'Customer-controlled execution boundary.',s=>{
   const c=this.find(s.cases,id,revision);if(['CANCELLED','VERIFIED'].includes(c.state))throw new MissionError('case_closed');
   if(action==='cancel'){transition(c,'CANCELLED');c.steps.forEach(s=>{s.runId=null;});}
   else if(action==='pause'){if(c.state!=='RUNNING')throw new MissionError('case_not_running');c.paused=true;}
   else{
    const running=c.steps.find(s=>s.state==='RUNNING');if(running){const skill=skillById(running.skillId)!;if(Date.now()-Date.parse(running.startedAt!)<skill.timeoutMs+2000)throw new MissionError('step_lease_active');running.state='FAILED';running.runId=null;running.error='interrupted_read';transition(c,'FAILED');}
    const failed=c.steps.find(s=>s.state==='FAILED');if(failed){if(failed.attempts>=skillById(failed.skillId)!.maxAttempts)throw new MissionError('retry_limit');failed.state='PENDING';failed.error=null;transition(c,'RUNNING');c.blocker=null;}
    else if(c.state!=='RUNNING')throw new MissionError('replan_required');c.paused=false;
   }
   this.touch(c);return c;
  });
 }
 async verify(actor:Actor,id:string,revision:number){permission(actor,'approve');return this.ledger.mutate(actor,'ARTIFACTS_VERIFIED',id,'Owner review and current source references passed; commercial outcome not verified.',s=>{const c=this.find(s.cases,id,revision);if(c.state!=='COMPLETED'||!c.decisions.some(d=>d.kind==='DELIVERABLE'&&d.status==='APPROVED'&&d.digest===deliverableDigest(c)))throw new MissionError('deliverable_review_required');const q=c.steps.find(s=>s.id==='qualify')?.result;if(!q?.candidates.length||q.evidence.some(e=>e.status!=='SOURCE_RECORDED'||Date.now()-Date.parse(e.observedAt)>30*86400000))throw new MissionError('evidence_not_verifiable');transition(c,'VERIFIED');this.touch(c);return c;});}
 async handoff(actor:Actor,id:string,revision:number,expectedDigest:string){permission(actor,'approve');if(!this.sink)throw new MissionError('handoff_unavailable',503);
  const reserved=await this.ledger.mutate(actor,'HANDOFF_RESERVED',id,'Owner confirmed saving the approved shortlist to N0RO Leads; no contact discovery or sending.',s=>{const c=this.find(s.cases,id,revision);
   if(!['COMPLETED','VERIFIED'].includes(c.state)||!c.decisions.some(d=>d.kind==='DELIVERABLE'&&d.status==='APPROVED'&&d.digest===deliverableDigest(c)))throw new MissionError('deliverable_review_required');
   if(expectedDigest!==deliverableDigest(c))throw new MissionError('approval_stale');if(c.handoff?.status==='SAVED')throw new MissionError('handoff_already_saved');if((c.handoff?.attempts??0)>=3)throw new MissionError('retry_limit');
   const shortlist=c.steps.find(s=>s.id==='packet')?.result?.packet?.shortlist??[];if(!shortlist.length)throw new MissionError('qualified_shortlist_required');
   c.handoff={status:'PENDING',digest:expectedDigest,attempts:(c.handoff?.attempts??0)+1,requestedAt:time(),listId:c.handoff?.listId??null,listName:c.handoff?.listName??null,entityIds:[],verifiedAt:null,error:null};this.touch(c);return {c,shortlist};
  });
  let saved:Awaited<ReturnType<ShortlistSink>>|null=null,error:string|null=null;
  try{saved=await this.sink(actor.tenantId,reserved.c,reserved.shortlist);const found=new Set(saved.verifiedIds);if(!saved.entityIds.length||saved.entityIds.some(x=>!found.has(x)))throw new MissionError('handoff_unverified');}catch(e){error=e instanceof MissionError?e.code:'handoff_failed';}
  return this.ledger.mutate(actor,error?'HANDOFF_FAILED':'HANDOFF_VERIFIED',id,error??'Leads list re-read from storage; every shortlisted account is present.',s=>{
   const c=s.cases.find(c=>c.id===id)!;if(c.handoff?.status!=='PENDING'||c.handoff.attempts!==reserved.c.handoff!.attempts)return c;
   c.handoff={...c.handoff,status:error?'FAILED':'SAVED',listId:saved?.listId??c.handoff.listId,listName:saved?.listName??c.handoff.listName,entityIds:saved?.entityIds??[],verifiedAt:error?null:time(),error};this.touch(c);return c;
  });
 }
 /** Re-runnable: each run recomputes every storefront link from current audited Commerce identity and replaces the previous result. */
 async linkIdentities(actor:Actor,id:string,revision:number){permission(actor,'approve');if(!this.linker)throw new MissionError('identity_link_unavailable',503);
  const reserved=await this.ledger.mutate(actor,'IDENTITY_LINK_RESERVED',id,'Owner requested canonical company identity linking for the saved shortlist; no contact discovery, drafting or sending.',s=>{const c=this.find(s.cases,id,revision);
   if(!['COMPLETED','VERIFIED'].includes(c.state)||!c.decisions.some(d=>d.kind==='DELIVERABLE'&&d.status==='APPROVED'&&d.digest===deliverableDigest(c)))throw new MissionError('deliverable_review_required');
   if(c.handoff?.status!=='SAVED'||!c.handoff.listId)throw new MissionError('handoff_required');if(c.handoff.digest!==deliverableDigest(c))throw new MissionError('approval_stale');
   c.identity={status:'PENDING',attempts:(c.identity?.attempts??0)+1,requestedAt:time(),completedAt:null,links:c.identity?.links??[],error:null};this.touch(c);return c;
  });
  let links:IdentityLink[]=[],error:string|null=null;
  try{links=await this.linker(actor.tenantId,reserved,reserved.handoff!);const expected=new Set(reserved.handoff!.entityIds);if(!links.length||links.length!==expected.size||links.some(l=>!expected.has(l.entityId))||links.some(l=>l.status==='RESOLVED'&&(!l.companyId||!l.listItemId)))throw new MissionError('identity_link_unverified');}catch(e){error=e instanceof MissionError?e.code:'identity_link_failed';}
  const counts=['RESOLVED','AMBIGUOUS','UNRESOLVED'].map(k=>`${links.filter(l=>l.status===k).length} ${k.toLowerCase()}`).join(', ');
  return this.ledger.mutate(actor,error?'IDENTITY_LINK_FAILED':'IDENTITY_LINKED',id,error??`Audited Commerce identities re-read: ${counts}. Unresolved storefronts were not linked.`,s=>{
   const c=s.cases.find(c=>c.id===id)!;if(c.identity?.status!=='PENDING'||c.identity.attempts!==reserved.identity!.attempts)return c;
   c.identity={...c.identity,status:error?'FAILED':'LINKED',completedAt:error?null:time(),links:error?c.identity.links:links,error};this.touch(c);return c;
  });
 }
 async value(actor:Actor,id:string,revision:number,amountCents:number,basis:string){permission(actor,'approve');if(!Number.isSafeInteger(amountCents)||amountCents<0||amountCents>100_000_000||!basis.trim()||basis.length>1000)throw new MissionError('invalid_value',400);return this.ledger.mutate(actor,'CUSTOMER_VALUE_CONFIRMED',id,'Customer supplied economic value and measurement basis; not independently audited.',s=>{const c=this.find(s.cases,id,revision);if(c.state!=='VERIFIED')throw new MissionError('verified_artifacts_required');c.customerValue={amountCents,basis,confirmedAt:time()};this.touch(c);return c;});}
}
