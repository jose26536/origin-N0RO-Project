import { randomUUID } from 'node:crypto';
import { CaseLedger, digest } from './ledger';
import { MissionDirector } from './director';
import { MissionError, time, type Actor, type BusinessCase } from './contracts';
import { permission } from './policy';
import { observationSchema, type CognitiveState, type FollowupJob } from './cognitive-contracts';
import { diagnose } from './domain-intelligence';
import { reasonOffline, selectContext, type ReasoningTransport } from './reasoning';
import { capabilityGraph, graphHash, interpretRequest, productContext } from './product-intelligence';
const state=(c:BusinessCase):CognitiveState=>c.cognitive??={observations:[],reasoning:[]};
const job=(kind:FollowupJob['kind'],delayMs=0):FollowupJob=>({id:randomUUID(),kind,status:'PENDING',dueAt:new Date(Date.now()+delayMs).toISOString(),attempts:0,leaseUntil:null,runId:null,error:null});
export class CognitiveEngine{
 constructor(readonly ledger:CaseLedger,readonly director:MissionDirector,private entitled=true){}
 private change<T>(actor:Actor,id:string,revision:number,type:string,fn:(c:BusinessCase)=>T){return this.ledger.mutate(actor,type,id,'Tenant-scoped cognitive workflow transition.',s=>{const c=s.cases.find(c=>c.id===id);if(!c)throw new MissionError('case_not_found',404);if(c.revision!==revision)throw new MissionError('revision_conflict');const value=fn(c);c.revision++;c.updatedAt=time();return value;});}
 async context(actor:Actor,id:string,page='/data/missions'){return productContext(actor,await this.ledger.get(actor,id),await this.ledger.twin(actor),page,this.entitled);}
 async guide(actor:Actor,id:string,revision:number,request:string){permission(actor,'approve');const intent=interpretRequest(request);return this.change(actor,id,revision,'PRODUCT_GUIDANCE_CREATED',c=>{state(c).guidance={graphVersion:capabilityGraph.version,graphHash:graphHash(),intent,request,createdAt:time(),lastFailure:null,completedActions:[],verified:false};return c;});}
 async advance(actor:Actor,id:string,revision:number){permission(actor,'approve');const c=await this.ledger.get(actor,id),context=await this.context(actor,id),guidance=c.cognitive?.guidance;if(!guidance||context.stale)throw new MissionError('product_knowledge_stale');if(c.revision!==revision)throw new MissionError('revision_conflict');const action=context.next.action;
  try{let result:BusinessCase;
   if(action==='plan')result=await this.director.plan(actor,id,revision);
   else if(action==='request_approval')result=await this.director.requestApproval(actor,id,revision);
   else if(action==='execute')result=await this.director.execute(actor,id,revision);
   else if(action==='resume')result=await this.director.control(actor,id,revision,'resume');
   else if(action==='verify')result=await this.director.verify(actor,id,revision);
   else throw new MissionError('guided_action_requires_human');
   return await this.change(actor,id,result.revision,'PRODUCT_POSTCONDITION_CHECKED',current=>{const g=state(current).guidance!;g.completedActions.push(`${action}:${current.state}`);g.lastFailure=current.state==='FAILED'||current.state==='BLOCKED'?current.blocker:null;g.verified=current.state==='VERIFIED';return current;});
  }catch(e){const latest=await this.ledger.get(actor,id);await this.change(actor,id,latest.revision,'PRODUCT_GUIDANCE_FAILED',current=>{state(current).guidance!.lastFailure=e instanceof MissionError?e.code:'guided_action_failed';});throw e;}
 }
 async investigate(actor:Actor,id:string,revision:number,input:unknown|null=null){permission(actor,'write');return this.change(actor,id,revision,'DOMAIN_PACKET_CREATED',c=>{if(!c.steps.find(s=>s.id==='sources')?.result)throw new MissionError('source_step_required');const s=state(c);if(input){const observation=observationSchema.parse(input);const candidates=c.steps.find(s=>s.id==='sources')!.result!.candidates;if(!candidates.some(x=>x.domain.replace(/^www\./,'').toLowerCase()===observation.domain.replace(/^www\./,'')))throw new MissionError('unknown_domain_entity');if(s.observations.length>=30)throw new MissionError('observation_capacity');s.observations.push(observation);}if(s.operations&&!['ESCALATED','CANCELLED'].includes(s.operations.status))throw new MissionError('active_operations_packet_locked');s.diagnosis=diagnose(c,s.observations);return c;});}
 async feedback(actor:Actor,id:string,revision:number,verdict:'USEFUL'|'INCOMPLETE'|'INCORRECT',basis:string){permission(actor,'approve');if(!basis.trim()||basis.length>1000)throw new MissionError('feedback_basis_required');return this.change(actor,id,revision,'SPECIALIST_FEEDBACK',c=>{const diagnosis=state(c).diagnosis;if(!diagnosis)throw new MissionError('diagnosis_required');diagnosis.handoff.status='ACKNOWLEDGED';diagnosis.handoff.feedback={verdict,basis,at:time()};return c;});}
 async schedule(actor:Actor,id:string,revision:number,delayMs:number,budgetActions:number){permission(actor,'approve');if(!this.entitled)throw new MissionError('leads_entitlement_required',402);if(!Number.isInteger(delayMs)||delayMs<0||delayMs>86400000||!Number.isInteger(budgetActions)||budgetActions<1||budgetActions>8)throw new MissionError('invalid_schedule');return this.change(actor,id,revision,'OPERATIONS_SCHEDULED',c=>{const s=state(c);if(c.state!=='VERIFIED'||!s.diagnosis)throw new MissionError('verified_packet_required');if(s.operations)throw new MissionError('operations_already_scheduled');s.operations={strategy:'REVIEW_THEN_LOCAL_FOLLOWUP',owner:'ACCOUNT_OWNER',status:'SCHEDULED',createdAt:time(),deadlineAt:new Date(Date.now()+86400000).toISOString(),budgetActions,actions:0,approval:null,packetDigest:digest(s.diagnosis),fixture:'TRANSIENT_FAILURE_ONCE',jobs:[job('REVIEW',delayMs)],receipts:[],escalation:null,costCents:0};return c;});}
 async decide(actor:Actor,id:string,revision:number,approved:boolean,reason:string){permission(actor,'approve');if(!reason.trim()||reason.length>1000)throw new MissionError('decision_reason_required');return this.change(actor,id,revision,'OPERATIONS_DECISION',c=>{const s=state(c),o=s.operations;if(!o||o.status!=='WAITING_FOR_APPROVAL'||o.approval?.status!=='PENDING'||o.approval.digest!==digest({packet:o.packetDigest,strategy:o.strategy}))throw new MissionError('operations_approval_unavailable');if(o.packetDigest!==digest(s.diagnosis))throw new MissionError('operations_packet_stale');o.approval.status=approved?'APPROVED':'REJECTED';o.approval.reason=reason;o.status='RUNNING';o.jobs.push(job(approved?'LOCAL_FOLLOWUP':'ESCALATE'));if(!approved)o.escalation='Owner rejected local follow-up; specialist handoff required.';return c;});}
 async cancel(actor:Actor,id:string,revision:number){permission(actor,'approve');return this.change(actor,id,revision,'OPERATIONS_CANCELLED',c=>{const o=state(c).operations;if(!o||['VERIFIED','ESCALATED','CANCELLED'].includes(o.status))throw new MissionError('operations_closed');o.status='CANCELLED';o.jobs.forEach(j=>{if(j.status!=='DONE'){j.status='FAILED';j.runId=null;j.error='cancelled';}});return c;});}
 async reason(actor:Actor,id:string,revision:number,transport:ReasoningTransport){permission(actor,'write');const c=await this.ledger.get(actor,id);if(c.revision!==revision)throw new MissionError('revision_conflict');if((c.cognitive?.reasoning.length??0)>=20)throw new MissionError('reasoning_trace_capacity');const start=performance.now();try{const result=await reasonOffline(c,transport);return await this.change(actor,id,revision,'OFFLINE_REASONING_VALIDATED',current=>{state(current).reasoning.push(result.trace);return {case:current,proposal:result.output};});}catch(e){await this.change(actor,id,revision,'OFFLINE_REASONING_REJECTED',current=>{state(current).reasoning.push({at:time(),mode:'OFFLINE_FIXTURE',status:'REJECTED',contextHash:digest(selectContext(c)),durationMs:Math.round(performance.now()-start),modelCalls:0,costCents:0,error:e instanceof MissionError?e.code:'invalid_reasoning_response'});});throw e;}}
 /** Poller calls this with authenticated local tenant; reservations and completions survive a process restart. */
 async tick(actor:Actor,id:string){permission(actor,'approve');if(!this.entitled)throw new MissionError('leads_entitlement_required',402);const current=await this.ledger.get(actor,id),o=current.cognitive?.operations;if(!o||['VERIFIED','ESCALATED','CANCELLED','WAITING_FOR_APPROVAL'].includes(o.status))return current;
  if(Date.now()<=Date.parse(o.deadlineAt)&&o.actions<o.budgetActions&&!o.jobs.some(j=>j.status==='PENDING'&&Date.parse(j.dueAt)<=Date.now()||j.status==='RESERVED'&&Date.parse(j.leaseUntil!)<=Date.now()))return current;
  const reservation=await this.change(actor,id,current.revision,'SCHEDULE_TICK',c=>{const s=state(c),op=s.operations!;if(c.state!=='VERIFIED'||op.packetDigest!==digest(s.diagnosis)){op.status='ESCALATED';op.escalation='Case or diagnostic packet changed; fresh review required.';return null;}
   if(Date.now()>Date.parse(op.deadlineAt)||(op.actions>=op.budgetActions||c.actions+op.actions>=c.contract.maxActions)){op.status='ESCALATED';op.escalation='Service-level deadline or action budget exhausted.';return null;}
   for(const j of op.jobs.filter(j=>j.status==='RESERVED'&&Date.parse(j.leaseUntil!)<=Date.now())){j.status=j.attempts>=2?'FAILED':'PENDING';j.runId=null;j.error='interrupted_local_action';}
   if(op.jobs.some(j=>j.status==='RESERVED'))return null;
   const j=op.jobs.find(j=>j.status==='PENDING'&&Date.parse(j.dueAt)<=Date.now());if(!j){if(op.jobs.some(j=>j.status==='FAILED')){op.status='ESCALATED';op.escalation='Retry limit exhausted.';}return null;}
   if(j.attempts>=2){op.status='ESCALATED';op.escalation='Retry limit exhausted.';return null;}j.status='RESERVED';j.attempts++;j.runId=randomUUID();j.leaseUntil=new Date(Date.now()+1500).toISOString();op.actions++;return structuredClone(j);
  });if(!reservation)return this.ledger.get(actor,id);
  // Intentional asynchronous boundary allows cancellation and actual worker interruption.
  await new Promise(r=>setTimeout(r,50));const latest=await this.ledger.get(actor,id);
  return this.change(actor,id,latest.revision,'SCHEDULE_RESULT',c=>{const op=state(c).operations!,j=op.jobs.find(j=>j.id===reservation.id)!;if(op.status==='CANCELLED'||j.runId!==reservation.runId||j.status!=='RESERVED')return c;
   j.runId=null;j.leaseUntil=null;
   if(j.kind==='LOCAL_FOLLOWUP'){
    if(op.approval?.status!=='APPROVED')throw new MissionError('operations_approval_required',403);
    if(j.attempts===1){j.status='PENDING';j.error='LOCAL_SIMULATED_SERVICE_TRANSIENT_FAILURE';j.dueAt=new Date(Date.now()+1000).toISOString();return c;}
    const key=digest({case:c.id,packet:op.packetDigest,job:j.id});if(!op.receipts.some(r=>r.idempotencyKey===key))op.receipts.push({idempotencyKey:key,service:'LOCAL_SIMULATED_FOLLOWUP',at:time(),result:'RECORDED'});op.jobs.push(job('VERIFY_RECEIPT',1000));
   }else if(j.kind==='REVIEW'){
    if(state(c).diagnosis!.contradictions.length){op.escalation='Conflicting domain evidence; no follow-up authorized.';op.jobs.push(job('ESCALATE',500));}
    else{op.status='WAITING_FOR_APPROVAL';op.approval={digest:digest({packet:op.packetDigest,strategy:op.strategy}),status:'PENDING',reason:'Authorize only a local simulated follow-up receipt. No customer contact.'};}
   }else if(j.kind==='VERIFY_RECEIPT'){
    const prior=op.jobs.find(x=>x.kind==='LOCAL_FOLLOWUP'&&x.status==='DONE');const key=prior?digest({case:c.id,packet:op.packetDigest,job:prior.id}):null;
    if(!key||op.receipts.filter(r=>r.idempotencyKey===key).length!==1)throw new MissionError('local_receipt_not_verified');op.status='VERIFIED';
   }else op.status='ESCALATED';j.status='DONE';j.error=null;return c;
  });
 }
}
