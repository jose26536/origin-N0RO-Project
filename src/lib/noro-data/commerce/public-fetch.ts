import { createHash, randomUUID } from 'node:crypto';
import { assertPublicHttpUrl } from '../ssrf';
import { PublicAccessPolicy, AccessBlocked, assertNoAccessChallenge, type AccessPolicy } from './access-policy';
import type { Evidence } from './types';
import { crawlSignal } from './crawl-lease';
export class PublicFetchError extends Error { constructor(message:string,readonly blocked=false,readonly status?:number){super(message);} }
// Per-host gates are shared across collector instances. No proxies, cookies or evasion.
const gates=new Map<string,{tail:Promise<void>;last:number}>();
export class PublicReader {
 readonly evidence:Evidence[]=[];
 readonly access:AccessPolicy;
 private cache=new Map<string,Evidence>();
 constructor(private fetcher:typeof fetch=fetch, private validate:(url:string)=>Promise<unknown>=assertPublicHttpUrl,access?:AccessPolicy,private intervalMs=1000,private maxBytes=8_000_000,private maxEvidenceBytes=48_000_000){
  const policyFetch=(async(input:string|URL|Request,init?:RequestInit)=>{const url=String(input);this.assertBudget();await this.turn(url);const response=await this.fetcher(input,init);const e=await this.retain(response,url);return new Response([204,205,304].includes(response.status)?null:e.body,{status:response.status,headers:e.headers});})as typeof fetch;
  this.access=access??new PublicAccessPolicy(policyFetch,validate);
 }
 private async turn(url:string){const host=new URL(url).host;let gate=gates.get(host);if(!gate){gate={tail:Promise.resolve(),last:0};if(gates.size>200)gates.delete(gates.keys().next().value!);gates.set(host,gate);}const turn=gate.tail.then(async()=>{await new Promise(r=>setTimeout(r,Math.max(0,this.intervalMs-(Date.now()-gate!.last))));gate!.last=Date.now();});gate.tail=turn.catch(()=>{});await turn;}
 private remainingBudget(){return this.maxEvidenceBytes-this.evidence.reduce((n,e)=>n+(e.byteSize??Buffer.byteLength(e.body)),0);}
 private assertBudget(){if(this.remainingBudget()<=0)throw new PublicFetchError('Observation evidence budget reached');}
 private async retain(response:Response,url:string):Promise<Evidence>{
  const limit=Math.min(this.maxBytes,Math.max(0,this.remainingBudget()));
  const chunks:Uint8Array[]=[];let size=0;let truncated=false;const stream=response.body?.getReader();if(stream)while(true){const part=await stream.read();if(part.done)break;size+=part.value.length;if(size>limit){chunks.push(part.value.subarray(0,Math.max(0,limit-(size-part.value.length))));size=limit;truncated=true;await stream.cancel();break;}chunks.push(part.value);}
  const body=Buffer.concat(chunks).toString('utf8');const headers=Object.fromEntries([...response.headers].filter(([k])=>/^(content-type|content-length|location|link|etag|last-modified|x-shop.*|retry-after)$/i.test(k)));
  const evidence:Evidence={id:randomUUID(),url,fetchedAt:new Date().toISOString(),sha256:createHash('sha256').update(body).digest('hex'),body,contentType:response.headers.get('content-type')??'',status:response.status,headers,byteSize:size,responseCompleteness:truncated?'PARTIAL':'COMPLETE'};
  this.evidence.push(evidence);if(truncated)throw new PublicFetchError(limit<this.maxBytes?'Observation evidence budget reached':'Source byte limit reached');return evidence;
 }
 clearResponseCache(){this.cache.clear();}
 async policy(url:string){await this.access.assert(url);}
 async read(input:string,init:RequestInit={},refresh=false):Promise<Evidence>{
  crawlSignal()?.throwIfAborted();
  const key=JSON.stringify([input,init.method??'GET',init.body??'']);const cached=this.cache.get(key);if(cached&&!refresh&&Date.now()-Date.parse(cached.fetchedAt)<60000)return cached;
  let url=input;
  for(let redirect=0;redirect<5;redirect++){
   const parsed=new URL(url);if(parsed.protocol!=='https:'||(parsed.port&&parsed.port!=='443')||parsed.username||parsed.password)throw new PublicFetchError('HTTPS public URL required',true);
   await this.validate(url);try{await this.access.assert(url);}catch(e){if(e instanceof AccessBlocked)throw new PublicFetchError('Robots/access policy blocked or unknown',true);throw e;}
   let response:Response|undefined;
   for(let attempt=0;attempt<3;attempt++){
    this.assertBudget();await this.turn(url);
    try{const signals=[AbortSignal.timeout(15000),crawlSignal(),init.signal].filter((s):s is AbortSignal=>!!s);response=await this.fetcher(url,{...init,headers:{'User-Agent':'N0roCommerce/1.0',...Object.fromEntries(new Headers(init.headers))},redirect:'manual',signal:AbortSignal.any(signals)});}catch(e){crawlSignal()?.throwIfAborted();if(e instanceof PublicFetchError)throw e;if(attempt===2)throw new PublicFetchError('Public fetch network/timeout failure');await new Promise(r=>setTimeout(r,500*2**attempt));continue;}
    if([429,502,503,504].includes(response.status)&&attempt<2){await this.retain(response,url);const requested=Number(response.headers.get('retry-after')??0);if(requested>30)throw new PublicFetchError('Provider retry delay exceeds observation budget',response.status===429,response.status);await new Promise(r=>setTimeout(r,Math.max(1000*2**attempt,Number.isFinite(requested)?requested*1000:0)));continue;}break;
   }
   if(!response)throw new PublicFetchError('Public fetch unavailable');
   if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');await this.retain(response,url);if(!location||init.method==='POST')throw new PublicFetchError('Unexpected redirect');url=new URL(location,url).href;continue;}
   const evidence=await this.retain(response,url);const body=evidence.body;
   if([401,403,423,429].includes(response.status))throw new PublicFetchError(`Public HTTP ${response.status}`,true,response.status);
   if(!response.ok)throw new PublicFetchError(`Public HTTP ${response.status}`,false,response.status);
   try{assertNoAccessChallenge(body);if(/<title>[^<]*(?:password|security check|attention required)/i.test(body)||/cf-chl-|captcha-container/i.test(body))throw new AccessBlocked();}catch{throw new PublicFetchError('Public access challenge',true,response.status);}
   this.cache.set(key,evidence);if(this.cache.size>150)this.cache.delete(this.cache.keys().next().value!);return evidence;
  }throw new PublicFetchError('Redirect limit',true);
 }
 allEvidence(){return [...new Map([...this.evidence,...this.access.evidence()].map(e=>[e.id,e])).values()];}
}
