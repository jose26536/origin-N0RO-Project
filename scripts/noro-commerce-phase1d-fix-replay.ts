import { readFile,writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { CommerceRepository } from '../src/lib/noro-data/commerce/repository';
import { parsePublicProducts } from '../src/lib/noro-data/commerce/public-json';
import { detectPublicTechnology } from '../src/lib/noro-data/commerce/detectors';
import type { Catalog,Evidence } from '../src/lib/noro-data/commerce/types';
async function main(){
 const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/noro_phase1dfix')throw new Error('Isolated local benchmark database required');
 const db=new PrismaClient({datasources:{db:{url}}});const repo=new CommerceRepository(db);const results:any[]=[];
 try{
  const original=JSON.parse(await readFile('docs/noro-commerce-phase1d-results.json','utf8'));const source=original.crawls.find((r:any)=>r.url==='https://armedangels.com'&&r.products>=7500);
  if(!source)throw new Error('Existing real large-catalog source unavailable');
  const evidence:Evidence[]=JSON.parse(gunzipSync(await readFile(source.evidenceFile)).toString()).evidence;
  const pages=evidence.filter(e=>new URL(e.url).pathname==='/products.json');const home=evidence.find(e=>e.contentType.includes('html')&&new URL(e.url).pathname==='/')!;
  const currencies=[...new Set(detectPublicTechnology(evidence.filter(e=>e.contentType.includes('html')||new URL(e.url).pathname==='/meta.json')).filter(d=>d.kind==='currency').map(d=>d.value))];if(currencies.length!==1)throw new Error('Replay currency not confirmed');
  const products=pages.flatMap(e=>parsePublicProducts(e.body,'https://armedangels.com',e.id,currencies[0]));if(products.length<5000)throw new Error('Real large-catalog evidence insufficient');
  for(const count of [100,500,1000,5000,products.length]){
   const catalog:Catalog={domain:'armedangels.com',name:'Armedangels',url:'https://armedangels.com',provider:'shopify-public-json',observedAt:pages.at(-1)!.fetchedAt,complete:false,completeness:'PARTIAL',pageHash:home.sha256,homeEvidenceId:home.id,storeEvidenceId:pages[0].id,products:products.slice(0,count),evidence};
   const start=performance.now();const accountId=`LOCAL_REAL_SOURCE_REPLAY-${randomUUID()}`;
   try{const persisted=await repo.ingest(accountId,catalog);results.push({classification:'REAL_SOURCE_REPLAY_LOCAL_PERSISTENCE',products:count,durationMs:performance.now()-start,status:'PASS',snapshotId:'snapshotId'in persisted?persisted.snapshotId:null,sourceEvidenceFile:source.evidenceFile,networkCalls:0,completeness:'PARTIAL',currency:currencies[0]});}
   catch(error){results.push({classification:'REAL_SOURCE_REPLAY_LOCAL_PERSISTENCE',products:count,durationMs:performance.now()-start,status:'FAIL',error:String(error),sourceEvidenceFile:source.evidenceFile,networkCalls:0});}
   await writeFile('docs/noro-commerce-phase1d-fix-evidence/large-catalog-replay.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results.at(-1)));
  }
 }finally{await db.$disconnect();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
