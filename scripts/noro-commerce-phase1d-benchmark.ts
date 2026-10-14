import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { PublicReader, PublicFetchError } from '../src/lib/noro-data/commerce/public-fetch';
import { detectPublicTechnology } from '../src/lib/noro-data/commerce/detectors';
import { normalizeStoreDomain } from '../src/lib/noro-data/commerce/identity';
import { ShopifyProviderChain } from '../src/lib/noro-data/commerce/provider-chain';
import { PrismaClient } from '@prisma/client';
import { StoreRegistry } from '../src/lib/noro-data/commerce/registry';
import { CommerceScheduler } from '../src/lib/noro-data/commerce/scheduler';
import { CommerceRepository } from '../src/lib/noro-data/commerce/repository';
import type { Evidence } from '../src/lib/noro-data/commerce/types';
const directory='docs/noro-commerce-phase1d-evidence';
const output='docs/noro-commerce-phase1d-results.json';
export const percentile=(values:number[],p:number)=>{const a=values.slice().sort((x,y)=>x-y);return a.length?a[Math.max(0,Math.ceil(a.length*p)-1)]:null;};
export function storefrontProof(html:string){return /(?:\/products\/[^\s"'<>]+|\/collections\/[^\s"'<>]+|application\/ld\+json[\s\S]{0,5000}"@type"\s*:\s*"Product"|name=["']add["']|action=["'][^"']*\/cart\/add)/i.test(html);}
export function exclusion(html:string){if(/(?:domain (?:is )?for sale|buy this domain|sedoparking|parkingcrew|this domain is parked)/i.test(html))return 'PARKED_DOMAIN';if(/(?:opening soon|coming soon)[\s\S]{0,1000}(?:password|launch)/i.test(html))return 'NO_STOREFRONT';return null;}
async function archive(name:string,evidence:Evidence[]){await writeFile(`${directory}/${name}.json.gz`,gzipSync(JSON.stringify({classification:'REAL',evidence})));}
async function parallel<T>(items:T[],n:number,f:(item:T)=>Promise<void>){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length)await f(items[i++]);}));}
async function main(){
 await mkdir(directory,{recursive:true});let data:any;
 try{data=JSON.parse(await readFile(output,'utf8'));}catch{data={startedAt:new Date().toISOString(),candidates:[],verification:[],crawls:[],discoverySources:[]};}
 const save=async()=>{await writeFile(`${output}.tmp`,JSON.stringify(data,null,2));await rename(`${output}.tmp`,output);};
 if(!data.candidates.length||process.argv.includes('--discover')){
  const old=(await readFile('docs/noro-shopify-50-domains.csv','utf8')).trim().split('\n').slice(1).map(line=>{const [domain,discovery_source,discovered_at]=line.split(',');return{domain,discovery_source,discovered_at,expected_platform:'shopify'};});
  const rows=[...old];const reader=new PublicReader();
  for(let page=1;page<=24;page++){
   const url=`https://shopiscout.com/?page=${page}`;
   try{const e=await reader.read(url);await archive(`source-${page}`,[e]);const domains=[...e.body.matchAll(/href="\/shopify-stores\/([^"/?]+)"/g)].map(m=>m[1]).filter(s=>s.includes('.'));for(const domain of domains)rows.push({domain:normalizeStoreDomain(domain),discovery_source:url,discovered_at:e.fetchedAt,expected_platform:'shopify'});data.discoverySources.push({url,status:'SUCCESS',candidates:domains.length,evidenceFile:`${directory}/source-${page}.json.gz`});console.log('SOURCE',page,domains.length);}catch(error){data.discoverySources.push({url,status:'FAILED',reason:String(error)});console.log('SOURCE_FAILED',page);}
  }
  data.candidatesFound=rows.length;data.candidates=[...new Map(rows.map(r=>[r.domain,r])).values()];await save();
 }
 const pending=data.candidates.filter((r:any)=>!data.verification.some((v:any)=>v.domain===r.domain));let writes=Promise.resolve();
 await parallel<any>(pending,8,async row=>{
  const reader=new PublicReader();const start=performance.now();let result:any={...row,verification_timestamp:new Date().toISOString(),verification_status:'UNKNOWN',live:false,active:false,shopify_evidence:[],catalog_evidence:[]};
  try{
   const dns=await lookup(row.domain,{all:true});result.dnsResolved=dns.length>0;
   const home=await reader.read(`https://${row.domain}`);result.live=true;result.final_url=home.url;result.http_status=home.status;
   const finalDomain=normalizeStoreDomain(home.url);result.canonical_domain=finalDomain;
   const denied=exclusion(home.body);if(denied)result.verification_status=denied;
   else{
    const detections=detectPublicTechnology([home]);const platform=detections.filter(d=>d.kind==='platform'&&d.detected);result.shopify_evidence=platform;
    let catalog=false;try{const e=await reader.read(`${new URL(home.url).origin}/products.json?limit=1`);const j=JSON.parse(e.body);if(Array.isArray(j.products)&&j.products.some((p:any)=>p.id&&p.title&&p.handle&&Array.isArray(p.variants)&&p.variants.length)){catalog=true;result.catalog_evidence.push({evidenceId:e.id,url:e.url,method:'PUBLIC_PRODUCT_JSON',productId:j.products[0].id});}}catch(error){result.catalogProbeReason=String(error);}
    const visible=storefrontProof(home.body);if(visible)result.catalog_evidence.push({evidenceId:home.id,url:home.url,method:'VISIBLE_PRODUCT_OR_COLLECTION_OR_CART_LINK'});
    result.active=catalog||visible;
    if(result.active&&platform.length)result.verification_status='ACTIVE_VERIFIED_SHOPIFY';
    else if(!result.active)result.verification_status='NO_STOREFRONT';
    else result.verification_status='UNKNOWN'; // Absence of Shopify signatures is not proof of another platform.
    if(finalDomain!==row.domain&&result.verification_status!=='ACTIVE_VERIFIED_SHOPIFY')result.verification_status='REDIRECTED_DOMAIN';
   }
  }catch(error){result.reason=String(error);result.verification_status=(error as any)?.code==='ENOTFOUND'?'DEAD_DOMAIN':error instanceof PublicFetchError&&error.blocked||/blocked|policy unknown|access challenge/i.test(String(error))?'BLOCKED':'UNKNOWN';}
  result.latencyMs=performance.now()-start;result.evidenceFile=`${directory}/verify-${row.domain}.json.gz`;result.evidenceRecords=reader.allEvidence().length;await archive(`verify-${row.domain}`,reader.allEvidence());data.verification.push(result);writes=writes.then(save);await writes;console.log('VERIFY',data.verification.length,data.candidates.length,row.domain,result.verification_status);
 });
 const seen=new Set<string>();const accepted=[];
 for(const v of data.verification.slice().sort((a:any,b:any)=>a.domain.localeCompare(b.domain))){
  if(v.verification_status!=='ACTIVE_VERIFIED_SHOPIFY')continue;
  const raw:Evidence[]=JSON.parse(requireGzip(await readFile(v.evidenceFile))).evidence;
  const identity=raw.map(e=>/Shopify\.shop\s*=\s*["']([^"']+\.myshopify\.com)/i.exec(e.body)?.[1]).find(Boolean)??v.canonical_domain??v.domain;
  v.shopIdentity=identity;if(seen.has(identity)){v.duplicateFinalStorefront=true;continue;}seen.add(identity);accepted.push(v);
 }
 data.activeVerifiedUnique=accepted.length;
 data.accepted=accepted.slice(0,500).map((v:any)=>({...v,domain:v.canonical_domain??v.domain}));
 await writeFile('docs/noro-shopify-500-domains.csv','domain,discovery_source,discovered_at,expected_platform\n'+data.accepted.map((r:any)=>`${r.domain},${r.discovery_source},${r.discovered_at},shopify`).join('\n')+'\n');await save();
 if(!process.argv.includes('--crawl'))return;
 const dbUrl=process.env.NORO_COMMERCE_TEST_DATABASE_URL;if(!dbUrl||!['localhost','127.0.0.1'].includes(new URL(dbUrl).hostname)||!/phase1d/.test(new URL(dbUrl).pathname))throw new Error('Dedicated phase1d loopback database required');
 const localUrl=new URL(dbUrl);localUrl.searchParams.set('connection_limit','32');localUrl.searchParams.set('pool_timeout','30');
 const db=new PrismaClient({datasources:{db:{url:localUrl.href}},log:[{level:'query',emit:'event'}]});let sqlWrites=0;db.$on('query',e=>{if(/^\s*(INSERT|UPDATE)/i.test(e.query))sqlWrites++;});
 const registry=new StoreRegistry(db);const repo=new CommerceRepository(db);const scheduler=new CommerceScheduler(db);const tenants=data.tenants??Array.from({length:4},(_,i)=>`phase1d-${randomUUID()}-tenant${i}`);data.tenants=tenants;await save();
 const sizes=async()=>({rows:await db.noroDataCommerceObservation.count({where:{accountId:{in:tenants}}}),bytes:Number((await db.$queryRaw<any[]>`SELECT pg_database_size(current_database()) AS bytes`)[0].bytes)});
 try{
  const before=await sizes();const registered=[];const regStart=performance.now();
  for(let i=0;i<data.accepted.length;i++){const r=data.accepted[i];const evidence:Evidence[]=JSON.parse(requireGzip(await readFile(r.evidenceFile))).evidence;const accountId=tenants[i%4];const found=await registry.register(accountId,r,{platform:'shopify',provider:'shopify-storefront-public',evidence,method:'LIVE_PUBLIC_TECHNICAL_AND_COMMERCE_PROOF'});registered.push({domain:r.domain,id:found.store.id,accountId,created:found.created});}
  data.registration={total:registered.length,created:registered.filter(s=>s.created).length,durationMs:performance.now()-regStart};
  let enqueued=0;const enqueueStart=performance.now();for(const tenant of tenants)enqueued+=await scheduler.enqueue(1000,tenant);data.scheduling={enqueued,enqueueMs:performance.now()-enqueueStart,queue:[],orchestrationLatencyMs:[]};await save();
  const expected=new Map(registered.map(s=>[s.id,s]));const calls=new Map<string,number>();const active=new Set<string>();let simultaneousDuplicates=0;const crawlStart=performance.now();
  const timer=setInterval(()=>{void db.noroDataCommerceJob.groupBy({by:['state'],where:{accountId:{in:tenants}},_count:true}).then(states=>data.scheduling.queue.push({at:new Date().toISOString(),states}));},5000);
  try{await Promise.all(Array.from({length:8},async(_,i)=>{const worker=new CommerceScheduler(db);while(true){const start=performance.now();const processed=await worker.processOne(async(account,id,url)=>{
   if(expected.get(id)?.accountId!==account)throw new Error('Cross tenant execution');if(active.has(id))simultaneousDuplicates++;active.add(id);calls.set(id,(calls.get(id)??0)+1);const t=performance.now();let crawl:any={accountId:account,storeId:id,url,startedAt:new Date().toISOString()};
   try{const c=await new ShopifyProviderChain().crawl(url,true);const archiveName=`crawl-${id}-${Date.now()}`;crawl={...crawl,status:c.completeness??(c.complete?'COMPLETE':'PARTIAL'),products:c.products.length,evidenceRecords:c.evidence.length,provider:c.provider,providerAttempts:c.providerAttempts,coverage:c.coverage,evidenceFile:`${directory}/${archiveName}.json.gz`,responses:c.evidence.map(e=>({url:e.url,status:e.status,byteSize:e.byteSize}))};await archive(archiveName,c.evidence);const ingested=await repo.ingest(account,c);crawl.ingestion={storeId:ingested.storeId,cached:ingested.cached,changeCount:ingested.changes.length};return{completeness:crawl.status};}
   catch(error){crawl.status=/blocked|403|401|policy/i.test(String(error))?'BLOCKED':'FAILED';crawl.reason=String(error);throw error;}
   finally{active.delete(id);crawl.durationMs=performance.now()-t;data.crawls.push(crawl);writes=writes.then(save);await writes;console.log('CRAWL',data.crawls.length,url,crawl.status);}
  },tenants[i%4]);if(!processed)break;data.scheduling.orchestrationLatencyMs.push(performance.now()-start);}}));}finally{clearInterval(timer);}
  const elapsed=performance.now()-crawlStart;const after=await sizes();const jobs=await db.noroDataCommerceJob.groupBy({by:['state'],where:{accountId:{in:tenants}},_count:true});const events=await db.noroDataCommerceChange.groupBy({by:['eventType'],where:{accountId:{in:tenants}},_count:true});
  const observations=await db.noroDataCommerceObservation.findMany({where:{accountId:{in:tenants}},select:{accountId:true,storeId:true}});
  data.realBenchmark={elapsedMs:elapsed,jobs,events,databaseBefore:before,databaseAfter:after,databaseGrowthBytes:after.bytes-before.bytes,observationRows:after.rows-before.rows,sqlWriteStatements:sqlWrites,crossTenantLeaks:observations.filter(o=>expected.get(o.storeId)?.accountId!==o.accountId).length,executions:Object.fromEntries(calls),repeatAttempts:[...calls.values()].filter(n=>n>1).length,simultaneousDuplicates,jobsPerHour:data.crawls.length*3600000/elapsed,medianMs:percentile(data.scheduling.orchestrationLatencyMs,.5),p95Ms:percentile(data.scheduling.orchestrationLatencyMs,.95),p99Ms:percentile(data.scheduling.orchestrationLatencyMs,.99),falsePositiveRate:null,changeGroundTruth:'Initial snapshots only; change accuracy cannot be measured without independently adjudicated consecutive observations'};
  await save();
 }finally{await db.$disconnect();}
}
import { gunzipSync } from 'node:zlib';
function requireGzip(b:Buffer){return gunzipSync(b).toString();}
if(process.argv[1]?.endsWith('noro-commerce-phase1d-benchmark.ts'))main().catch(error=>{console.error(error);process.exitCode=1;});
