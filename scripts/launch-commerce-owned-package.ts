/** Existing-corpus, read-only export. Production writes intentionally require a separate approved runner. */
import {PrismaClient} from '@prisma/client';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {ownedTables,validateBundle,transformBundle,type Bundle} from './launch-commerce-owned-transform';

const models:Record<string,string>={store:'noroDataCommerceStore',product:'noroDataCommerceProduct',snapshot:'noroDataCommerceSnapshot',evidence:'noroDataCommerceEvidence',discoveryEvidence:'noroDataCommerceDiscoveryEvidence',observation:'noroDataCommerceObservation',change:'noroDataCommerceChange',assessment:'noroDataCommerceAssessment',alias:'noroDataCommerceStoreAlias',signal:'noroDataCommerceSignal'};
async function main(){
  const root=resolve(process.cwd()), output=resolve(process.env.COMMERCE_PACKAGE_DIRECTORY??'/private/tmp/noro-owned-commerce-package');
  if(output.startsWith(root+'/'))throw Error('Large corpus packages must stay outside release/repository');
  const source=process.env.COMMERCE_SOURCE_DATABASE_URL;if(!source)throw Error('Explicit source database required');
  const parsed=new URL(source);if(!['localhost','127.0.0.1','[::1]'].includes(parsed.hostname))throw Error('Exporter only supports existing local corpus');parsed.searchParams.set('connection_limit','1');
  const original=JSON.parse(await readFile('docs/noro-commerce-phase2-5-evidence/recrawl.json','utf8')).stores;
  const added=JSON.parse(await readFile('/private/tmp/noro-phase3-3/ingest.json','utf8')).stores;
  const cohort=[...original,...added].map((r:any)=>({storeId:r.storeId,accountId:r.accountId}));
  if(cohort.length!==1000||new Set(cohort.map(r=>r.storeId)).size!==1000)throw Error('Exact original 1000-store cohort required');
  const destination=process.env.COMMERCE_DESTINATION_ACCOUNT_ID;
  const db=new PrismaClient({datasourceUrl:parsed.href});await mkdir(output,{recursive:true,mode:0o700});
  const manifest:any={version:'account-owned-publication-v1',createdAt:new Date().toISOString(),sourceCohortSize:1000,destinationAccountId:destination??null,productionWrites:0,records:[],failures:[],approvalRequired:true};
  let index=0;
  try{
    await db.$executeRawUnsafe('SET default_transaction_read_only = on');
    for(const c of cohort){
      if(process.env.COMMERCE_PACKAGE_LIMIT&&index++>=Number(process.env.COMMERCE_PACKAGE_LIMIT))break;
      try{
        const raw:any={};for(const table of ownedTables)raw[table]=await (db as any)[models[table]].findMany({where:table==='store'?{id:c.storeId,accountId:c.accountId}:{storeId:c.storeId,accountId:c.accountId},orderBy:table==='signal'?{signalId:'asc'}:{id:'asc'}});
        const bundle=JSON.parse(JSON.stringify(raw)) as Bundle, audit=validateBundle(bundle);
        const graphIds=[...new Set([bundle.store[0].domainEntityId,...bundle.signal.flatMap(s=>[s.domainId,s.companyId]),...bundle.assessment.flatMap(a=>[a.payload?.domainId,a.payload?.companyId])].filter((id):id is string=>typeof id==='string'&&!!id))];
        const entities=await db.noroDataEntity.findMany({where:{id:{in:graphIds}},orderBy:{id:'asc'}});
        if(entities.length!==graphIds.length||entities.some(e=>!['domain','company'].includes(e.type)||e.storagePolicy!=='reusable_attributed'||JSON.parse(e.attributes).accountId))throw Error('Missing/private public graph identity');
        const relationships=await db.noroDataRelationship.findMany({where:{fromId:{in:graphIds},toId:{in:graphIds},kind:'RESOLVES_TO',canonical:true},orderBy:{id:'asc'}});
        const graph={entities:JSON.parse(JSON.stringify(entities)),relationships:JSON.parse(JSON.stringify(relationships))};
        const payload=destination?{...transformBundle(bundle,destination),graph}:{bundle,graph,policy:'source-evidence-audit-only'};
        const serialized=JSON.stringify(payload), bytes=gzipSync(serialized), filename=c.storeId+'.json.gz';
        await writeFile(output+'/'+filename+'.tmp',bytes,{mode:0o600});await rename(output+'/'+filename+'.tmp',output+'/'+filename);
        manifest.records.push({...audit,domain:bundle.store[0].canonicalDomain??bundle.store[0].domain,filename,compressedBytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),signals:bundle.signal.length});
      }catch(error){manifest.failures.push({storeId:c.storeId,error:error instanceof Error?error.message:'Validation failed'});}
      await writeFile(output+'/manifest.json',JSON.stringify(manifest,null,2),{mode:0o600});
    }
    manifest.complete=manifest.records.length===1000&&manifest.failures.length===0;
    manifest.readyToImport=false;manifest.remainingGates=['Authenticated production destination account proof','Production backup and schema gates','Canonical shared graph conflict audit','Bounded destination persistence rehearsal'];
    await writeFile(output+'/manifest.json',JSON.stringify(manifest,null,2),{mode:0o600});
    console.log(JSON.stringify({exported:manifest.records.length,failed:manifest.failures.length,compressedBytes:manifest.records.reduce((n:number,r:any)=>n+r.compressedBytes,0),complete:manifest.complete,productionWrites:0}));
  }finally{await db.$disconnect();}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Package preparation failed');process.exitCode=1;});
