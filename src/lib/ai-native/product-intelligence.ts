import { digest } from './ledger';
import { MissionError, type Actor, type BusinessCase, type Twin } from './contracts';
import { productCapabilities } from './registry';
export const capabilityGraph={version:'noro-product.2',products:productCapabilities,workflow:{id:'ACQUISITION_REVIEW',route:'/data/missions',requires:['ACCOUNT_OWNER','BUSINESS_TWIN','LEADS_ENTITLEMENT','OWNER_PLAN_APPROVAL'],nodes:[{id:'context',screen:'Business twin',postcondition:'twin persisted'},{id:'plan',screen:'Mission canvas',postcondition:'typed plan persisted'},{id:'approval',screen:'Decision center',postcondition:'digest-bound owner decision'},{id:'execution',screen:'Mission canvas',postcondition:'source and packet steps persisted'},{id:'verification',screen:'Mission canvas',postcondition:'owner-reviewed source-backed artifacts'},{id:'diagnosis',screen:'Cognitive operations',postcondition:'evidence-linked diagnostic packet'},{id:'followup',screen:'Cognitive operations',postcondition:'durable local follow-up or justified escalation'}],edges:[['context','plan'],['plan','approval'],['approval','execution'],['execution','verification'],['verification','diagnosis'],['diagnosis','followup']]}} as const;
export const graphHash=()=>digest(capabilityGraph);
export function interpretRequest(request:string){
 if(request.length>2000||/\b(send|email|charge|deploy|delete|shell|scrape)\b/i.test(request))throw new MissionError('unsupported_product_action',403);
 if(!/\b(acquisition|shortlist|segment|prospects|target|leads)\b/i.test(request))throw new MissionError('clarification_required',400);
 return 'ACQUISITION_REVIEW' as const;
}
export function productContext(actor:Actor,c:BusinessCase,twin:Twin|null,page:string,entitled:boolean){
 if(![capabilityGraph.workflow.route,...capabilityGraph.products.products.map(p=>p.route)].includes(page))throw new MissionError('unknown_product_page',400);
 const stale=c.cognitive?.guidance?.graphHash!==graphHash();
 let next:{action:string;explanation:string;screen:string};
 if(actor.role!=='OWNER')next={action:'NONE',explanation:'Account owner permission is required for this guided workflow.',screen:'Decision center'};
 else if(!twin)next={action:'EDIT_TWIN',explanation:'Describe your offer, objectives and constraints first.',screen:'Business twin'};
 else if(!entitled)next={action:'NONE',explanation:'Verified Shopify Leads entitlement is required; guidance cannot bypass billing.',screen:'Mission canvas'};
 else if(c.state==='DRAFT')next={action:'plan',explanation:'Create a bounded read-only plan from your outcome contract.',screen:'Mission canvas'};
 else if(c.state==='PLANNED')next={action:'request_approval',explanation:'Ask the owner to approve the exact plan. No tools run yet.',screen:'Decision center'};
 else if(c.state==='WAITING_FOR_APPROVAL')next={action:'REVIEW',explanation:'Review the pending plan or deliverable and record a decision reason.',screen:'Decision center'};
 else if(c.state==='RUNNING')next={action:c.paused?'resume':'execute',explanation:'Run only the next approved dependency-ready skill.',screen:'Mission canvas'};
 else if(c.state==='FAILED')next={action:'resume',explanation:'Recover the failed read within its retry limit; completed checkpoints are reused.',screen:'Mission canvas'};
 else if(c.state==='COMPLETED')next={action:'verify',explanation:'Verify current source-backed artifacts after owner review.',screen:'Mission canvas'};
 else if(c.state==='VERIFIED')next={action:'DIAGNOSE',explanation:'Investigate source readiness, conflicts and offer-fit uncertainty.',screen:'Cognitive operations'};
 else next={action:'NONE',explanation:c.blocker??'Case is closed or needs a revised contract.',screen:'Case intelligence'};
 return {graphVersion:capabilityGraph.version,graphHash:graphHash(),page,role:actor.role,permissions:{canGuide:actor.role==='OWNER',leadsEntitled:entitled},workflowState:c.state,stale, next,knowledgeSource:'EXPLICIT_APPLICATION_METADATA',modelCalls:0};
}
