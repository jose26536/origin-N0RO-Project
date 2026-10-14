import type { NextRequest } from "next/server";
import { parseBearer, resolveRequestId, NORO_DATA_MAX_BODY_BYTES } from "../http";
import { withNoroCoreResponse } from "../response";
import { OutreachService } from "./service";
const leadsEntitled=async(accountId:string)=>Boolean(await (await import("../billing-repository")).activeLaunchContract(accountId,"leads"));
export async function handleOutreach(service:OutreachService, opts:{accountId?:string|null;authorization?:string|null;requestId?:string|null;method:string;input:Record<string,unknown>;entitled?:(accountId:string)=>Promise<boolean>}) {
  const requestId=resolveRequestId(opts.requestId),store=service.store;
  const respond=(status:number,body:Record<string,unknown>)=>({status,body:withNoroCoreResponse({requestId,capability:"leads.outreach",provider:"noro-outreach",...body})});
  let accountId=opts.accountId,keyId="session";
  if(!accountId){const key=await store.findKey(parseBearer(opts.authorization));if(!key)return respond(401,{ok:false,code:"unauthorized"});if(key.scopes.length&&!key.scopes.includes("*")&&!key.scopes.includes("leads.outreach"))return respond(403,{ok:false,code:"forbidden_scope"});accountId=key.accountId;keyId=key.id;}
  const account=await store.getAccount(accountId);
  if(!account)return respond(401,{ok:false,code:"unauthorized"});
  if(account.killSwitch||await store.isKilled("global")||await store.isKilled("outreach"))return respond(423,{ok:false,code:"outreach_paused"});
  if(!await (opts.entitled??leadsEntitled)(accountId))return respond(402,{ok:false,code:"trial_required"});
  if(await store.hitRateLimit(`outreach-api:${accountId}`,20))return respond(429,{ok:false,code:"rate_limited"});
  const input=opts.input,campaignId=String(input.campaignId??"");
  try {
    let data:unknown;
    if(opts.method==="GET"&&input.action==="intelligence") {const {outreachCompanyIntelligence}=await import("./intelligence");data=await outreachCompanyIntelligence(accountId,String(input.companyId??""),service.repository);}
    else if(opts.method==="GET") {data=input.action==="readiness"?await service.readiness():input.action==="targets"?await service.targets(accountId,campaignId):await service.analytics(accountId,campaignId);}
    else if(opts.method==="POST") {
      switch(input.action) {
        case "draft":data=await service.draft(accountId,{campaignId,companyId:String(input.companyId??""),personId:String(input.personId??"")});break;
        case "approve":if(!Array.isArray(input.messageIds)||input.messageIds.some(v=>typeof v!=="string"))throw Error("explicit_approval_required");data=await service.approve(accountId,campaignId,input.messageIds as string[],input.authorizeSend===true);break;
        case "queue":data=await service.queue(accountId,campaignId,String(input.approvalId??""),String(input.scheduledAt??""));break;
        case "run":if(input.execute!==true)throw Error("explicit_execution_required");data=await service.runOne(accountId);break;
        case "disable":await service.disable(accountId,campaignId);data={disabled:true};break;
        case "suppress":await service.suppress(accountId,String(input.email??""),campaignId||null);data={suppressed:true};break;
        default:return respond(400,{ok:false,code:"invalid_action"});
      }
    }else return respond(405,{ok:false,code:"method_not_allowed"});
    const value=data as Record<string,unknown>,blocked=value?.ok===false;
    await store.recordUsage({accountId,keyId,endpoint:"leads.outreach",provider:"noro-outreach",credits:0,cogsUsd:0,latencyMs:0,cacheHit:true,status:blocked?"error":"ok",requestId});
    return respond(blocked?403:200,{ok:!blocked,data,availability:blocked?{STATUS:"BLOCKED",reason:value.code}:{STATUS:"AVAILABLE",scope:"controlled_local_workflow"},provenance:value?.provenance??(Array.isArray(data)?data.map(m=>m.evidence):null),errors:blocked?[{code:value.code}]:[],usage:{providerUnits:0,creditsUsed:0,meaning:"Local outreach operation; sends use the separately gated worker."}});
  }catch(e){const code=e instanceof Error?e.message:"outreach_failed";return respond(code==="outreach_busy"?409:code.includes("not_found")?404:400,{ok:false,code,message:code});}
}
export async function serveOutreach(request:NextRequest,method:string) {
  const {getOutreachService}=await import("./runtime");const {readAccountId}=await import("../console-session");
  const requestId=request.headers.get("x-request-id");
  if(method==="POST"&&!request.headers.get("authorization")&&request.headers.get("origin")!==request.nextUrl.origin)return Response.json(withNoroCoreResponse({ok:false,requestId:resolveRequestId(requestId),code:"forbidden_origin"}),{status:403});
  if(Number(request.headers.get("content-length")??0)>NORO_DATA_MAX_BODY_BYTES)return Response.json(withNoroCoreResponse({ok:false,requestId:resolveRequestId(requestId),code:"payload_too_large"}),{status:413});
  let input:Record<string,unknown>={};
  if(method==="GET")request.nextUrl.searchParams.forEach((v,k)=>{input[k]=v;});else {const raw=await request.text();if(Buffer.byteLength(raw)>NORO_DATA_MAX_BODY_BYTES)return Response.json(withNoroCoreResponse({ok:false,requestId:resolveRequestId(requestId),code:"payload_too_large"}),{status:413});try{input=JSON.parse(raw);if(!input||Array.isArray(input)||typeof input!=="object")throw Error();}catch{return Response.json(withNoroCoreResponse({ok:false,requestId:resolveRequestId(requestId),code:"invalid_json"}),{status:400});}}
  const result=await handleOutreach(getOutreachService(),{accountId:request.headers.get("authorization")?null:await readAccountId(),authorization:request.headers.get("authorization"),requestId,method,input});
  return Response.json(result.body,{status:result.status,headers:{"x-request-id":String(result.body.requestId)}});
}
