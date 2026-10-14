import { MissionError, type Actor, type BusinessCase, type CaseState } from './contracts';
export function permission(actor:Actor,action:'read'|'write'|'approve') {
 if(!actor.tenantId||actor.tenantId.length>200)throw new MissionError('authentication_required',401);
 if(action!=='read'&&actor.role==='VIEWER'||action==='approve'&&actor.role!=='OWNER')throw new MissionError('role_denied',403);
 if(!['OWNER','ANALYST','VIEWER'].includes(actor.role))throw new MissionError('role_denied',403);
}
const transitions:Record<CaseState,CaseState[]>={DRAFT:['PLANNED','BLOCKED','CANCELLED'],PLANNED:['WAITING_FOR_APPROVAL','BLOCKED','CANCELLED'],RUNNING:['RUNNING','BLOCKED','FAILED','COMPLETED','WAITING_FOR_APPROVAL','CANCELLED'],WAITING_FOR_APPROVAL:['RUNNING','COMPLETED','BLOCKED','CANCELLED'],BLOCKED:['PLANNED','RUNNING','WAITING_FOR_APPROVAL','CANCELLED'],FAILED:['PLANNED','RUNNING','CANCELLED'],COMPLETED:['VERIFIED','CANCELLED'],VERIFIED:[],CANCELLED:[]};
export function transition(c:BusinessCase,to:CaseState){if(c.state!==to&&!transitions[c.state].includes(to))throw new MissionError('invalid_transition');c.state=to;}
export function assertTool(c:BusinessCase,skill:{id:string;tool:string|null;maximumCostCents:number}) {
 if(skill.tool&&!c.contract.allowedTools.includes(skill.tool))throw new MissionError('tool_not_allowed',403);
 if(c.actions>=c.contract.maxActions)throw new MissionError('action_budget_exhausted');
 if(c.costCents+skill.maximumCostCents>c.contract.budgetCents)throw new MissionError('spend_budget_exhausted');
 if(Date.now()>Date.parse(c.createdAt)+c.contract.horizonDays*86400000)throw new MissionError('time_horizon_exhausted');
}
/** Treat source strings as inert text: never evaluate, browse, execute or map them to actions. */
export function safeSourceUrl(value:string){try {const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash?u.href:null;}catch{return null;}}
