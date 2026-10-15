import { z } from 'zod';
import { runtime as missionRuntime, assertLocalRuntime, assertMissionRuntime, assertStorageHeadroom, originAllowed } from '@/lib/ai-native/runtime';
import { MissionError, twinSchema, contractSchema, planEditSchema } from '@/lib/ai-native/contracts';
import { skills, skillSchemas, productCapabilities } from '@/lib/ai-native/registry';
import { capabilityGraph } from '@/lib/ai-native/product-intelligence';
import { observationSchema } from '@/lib/ai-native/cognitive-contracts';
import { evaluateCase } from '@/lib/ai-native/evaluation';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
function missionRequest(req:Request){const {mode}=assertMissionRuntime();if(mode==='LOCAL'){assertLocalRuntime();const url=new URL(req.url);if(!['127.0.0.1','localhost'].includes(url.hostname))throw new MissionError('local_milestone_only',503);}return mode;}
function failure(e:unknown){return reply({error:e instanceof MissionError?e.code:e instanceof z.ZodError?'invalid_input':'mission_unavailable'},e instanceof MissionError?e.status:e instanceof z.ZodError?400:503);}
export async function GET(req:Request){try{const mode=missionRequest(req);const r=await missionRuntime();const state=await r.ledger.read(r.actor);
 const internal=mode==='LOCAL'?{skills,skillSchemas,capabilityGraph}:{};
 return reply({twin:await r.ledger.twin(r.actor),cases:state.cases,events:state.events,...internal,capabilities:productCapabilities,evaluations:state.cases.map(evaluateCase),mode:mode==='LOCAL'?'LOCAL_ONLY_NO_EXTERNAL_ACTIONS':'STORED_EVIDENCE_NO_EXTERNAL_ACTIONS',guidance:await Promise.all(state.cases.filter(c=>c.cognitive?.guidance).map(async c=>({id:c.id,...await r.cognitive.context(r.actor,c.id)})))});}catch(e){return failure(e);}}
const base={id:z.string().uuid(),revision:z.number().int().positive()};
const commands=z.discriminatedUnion('command',[
 z.object({command:z.literal('guide'),...base,request:z.string().trim().min(1).max(2000)}).strict(),
 z.object({command:z.enum(['guide_next','diagnose','schedule_tick','operations_cancel']),...base}).strict(),
 z.object({command:z.literal('observe'),...base,input:observationSchema}).strict(),
 z.object({command:z.literal('feedback'),...base,verdict:z.enum(['USEFUL','INCOMPLETE','INCORRECT']),basis:z.string().trim().min(1).max(1000)}).strict(),
 z.object({command:z.literal('schedule'),...base,delayMs:z.number().int().min(0).max(86400000),budgetActions:z.number().int().min(1).max(8)}).strict(),
 z.object({command:z.literal('operations_decide'),...base,approved:z.boolean(),reason:z.string().trim().min(1).max(1000)}).strict(),
 z.object({command:z.literal('twin'),input:twinSchema.nullable(),revision:z.number().int().nonnegative()}).strict(),
 z.object({command:z.literal('create'),input:contractSchema}).strict(),
 z.object({command:z.enum(['plan','request_approval','execute','pause','resume','cancel','verify']),...base}).strict(),
 z.object({command:z.literal('replan'),...base,input:contractSchema}).strict(),
 z.object({command:z.literal('edit_plan'),...base,input:planEditSchema}).strict(),
 z.object({command:z.literal('decide'),...base,decisionId:z.string().uuid(),approved:z.boolean(),reason:z.string().trim().min(1).max(1000)}).strict(),
 z.object({command:z.literal('handoff'),...base,deliverableDigest:z.string().regex(/^[a-f0-9]{64}$/),confirm:z.literal(true)}).strict(),
 z.object({command:z.literal('link_identities'),...base,confirm:z.literal(true)}).strict(),
 z.object({command:z.literal('value'),...base,amountCents:z.number().int().min(0).max(100000000),basis:z.string().trim().min(1).max(1000)}).strict(),
]);
export async function POST(req:Request){try{
 const mode=missionRequest(req);if(!originAllowed(mode,req.headers))throw new MissionError('origin_denied',403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw new MissionError('json_required',415);
 const body=await req.text();if(Buffer.byteLength(body)>128000)throw new MissionError('request_too_large',413);
 let raw:unknown;try{raw=JSON.parse(body);}catch{throw new MissionError('invalid_json',400);}const cmd=commands.parse(raw),r=await missionRuntime();
 if((cmd.command==='create'||cmd.command==='replan')&&cmd.input.icpId){const {listIcps}=await import('@/lib/noro-data/leads/icp');if(!(await listIcps(r.store,r.actor.tenantId)).some(icp=>icp.id===cmd.input.icpId))throw new MissionError('icp_not_found',404);}
 if(await r.store.hitRateLimit(`ai-native:${r.actor.tenantId}`,30))throw new MissionError('rate_limited',429);
 if(r.mode==='PRODUCTION')await assertStorageHeadroom(r.root);
 let result:unknown;
 if(cmd.command==='guide')result=await r.cognitive.guide(r.actor,cmd.id,cmd.revision,cmd.request);
 else if(cmd.command==='guide_next')result=await r.cognitive.advance(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='diagnose')result=await r.cognitive.investigate(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='observe')result=await r.cognitive.investigate(r.actor,cmd.id,cmd.revision,cmd.input);
 else if(cmd.command==='feedback')result=await r.cognitive.feedback(r.actor,cmd.id,cmd.revision,cmd.verdict,cmd.basis);
 else if(cmd.command==='schedule')result=await r.cognitive.schedule(r.actor,cmd.id,cmd.revision,cmd.delayMs,cmd.budgetActions);
 else if(cmd.command==='operations_decide')result=await r.cognitive.decide(r.actor,cmd.id,cmd.revision,cmd.approved,cmd.reason);
 else if(cmd.command==='operations_cancel')result=await r.cognitive.cancel(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='schedule_tick')result=await r.cognitive.tick(r.actor,cmd.id);
 else if(cmd.command==='twin')result=await r.ledger.saveTwin(r.actor,cmd.input,cmd.revision);
 else if(cmd.command==='create')result=await r.director.create(r.actor,cmd.input);
 else if(cmd.command==='plan')result=await r.director.plan(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='replan')result=await r.director.replan(r.actor,cmd.id,cmd.revision,cmd.input);
 else if(cmd.command==='edit_plan')result=await r.director.edit(r.actor,cmd.id,cmd.revision,cmd.input);
 else if(cmd.command==='request_approval')result=await r.director.requestApproval(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='decide')result=await r.director.decide(r.actor,cmd.id,cmd.revision,cmd.decisionId,cmd.approved,cmd.reason);
 else if(cmd.command==='execute')result=await r.director.execute(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='verify')result=await r.director.verify(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='handoff')result=await r.director.handoff(r.actor,cmd.id,cmd.revision,cmd.deliverableDigest);
 else if(cmd.command==='link_identities')result=await r.director.linkIdentities(r.actor,cmd.id,cmd.revision);
 else if(cmd.command==='value')result=await r.director.value(r.actor,cmd.id,cmd.revision,cmd.amountCents,cmd.basis);
 else result=await r.director.control(r.actor,cmd.id,cmd.revision,cmd.command);
 return reply({result});
 }catch(e){return failure(e);}}
