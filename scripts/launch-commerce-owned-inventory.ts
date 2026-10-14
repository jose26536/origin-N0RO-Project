/** Exact existing cohort inventory; read-only, no fetched data and no inferred accounts. */
import {PrismaClient} from '@prisma/client';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {auditSignal,fromRow} from '../src/lib/noro-data/commerce/intelligence/repository';
import {fingerprintFor} from '../src/lib/noro-data/commerce/intelligence/signals';
import {digest} from '../src/lib/noro-data/commerce/intelligence/events';
const tables=['Store','Product','Snapshot','Evidence','DiscoveryEvidence','Observation','Change','Assessment','StoreAlias','Signal'];
async function main(){
 const url=new URL(process.env.COMMERCE_SOURCE_DATABASE_URL??'');if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Existing local source only');url.searchParams.set('connection_limit','1');
 const a=JSON.parse(await readFile('docs/noro-commerce-phase2-5-evidence/recrawl.json','utf8')).stores,b=JSON.parse(await readFile('/private/tmp/noro-phase3-3/ingest.json','utf8')).stores;
 const ids=[...a,...b].map((s:any)=>s.storeId);if(ids.length!==1000||new Set(ids).size!==1000)throw Error('Exact cohort invalid');
 const db=new PrismaClient({datasourceUrl:url.href});
 try{
  await db.$executeRawUnsafe('SET default_transaction_read_only = on');
  const stores=await db.noroDataCommerceStore.findMany({where:{id:{in:ids}},select:{id:true,accountId:true,domain:true,canonicalDomain:true,domainEntityId:true}});
  const counts:Record<string,number>={};for(const t of tables){const predicate=t==='Store'?'id':'"storeId"';const r=await db.$queryRawUnsafe<any[]>(`SELECT count(*)::int n FROM "NoroDataCommerce${t}" WHERE ${predicate}=ANY($1::text[])`,ids);counts[t]=r[0].n;}
  const companies=await db.$queryRawUnsafe<any[]>(`SELECT DISTINCT ON ("storeId") "storeId", payload FROM "NoroDataCommerceAssessment" WHERE "storeId"=ANY($1::text[]) AND kind='COMPANY_RESOLUTION' ORDER BY "storeId","observedAt" DESC`,ids);
  const signals=await db.noroDataCommerceSignal.findMany({where:{storeId:{in:ids}}});let broken=0,invalidFingerprint=0;for(const row of signals){const s=fromRow(row as unknown as Record<string,unknown>);if(!(await auditSignal(db,s)).valid)broken++;if(fingerprintFor(s)!==s.signalFingerprint||digest(['signal',s.signalFingerprint])!==s.signalId)invalidFingerprint++;}
  const domains=stores.map(s=>s.canonicalDomain??s.domain), csv=await readFile('docs/noro-commerce-phase3-3-domains.csv');
  const result={reality:'REAL_EXISTING_LOCAL_CORPUS_READ_ONLY',capturedAt:new Date().toISOString(),sourceCsvSha256:createHash('sha256').update(csv).digest('hex'),sourceStores:stores.length,canonicalDomainsPresent:stores.filter(s=>s.canonicalDomain).length,domainEntitiesPresent:stores.filter(s=>s.domainEntityId).length,uniqueRecordedDomains:new Set(domains).size,duplicateRecordedDomains:domains.length-new Set(domains).size,rowCounts:counts,distinctCurrentCompanyIdentities:new Set(companies.flatMap(s=>s.payload.companyId?[s.payload.companyId]:[])).size,registryVerifiedCurrentCompanies:companies.filter(s=>s.payload.registryVerified===true).length,signalsAudited:signals.length,brokenSignalEvidenceChains:broken,invalidSignalFingerprints:invalidFingerprint,destinationAccountId:null,productionWrites:0,readyToImport:false};
  await writeFile('docs/launch-execution/owned-corpus-inventory.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{await db.$disconnect();}
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Inventory failed');process.exitCode=1;});
