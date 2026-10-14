// Local-only existing-history pass. No provider, collector, outreach or network API calls.
import {PrismaClient} from '@prisma/client';
import {readLifecyclePolicy} from '../src/lib/noro-data/commerce/intelligence/lifecycle';
import {processStoreIntelligence} from '../src/lib/noro-data/commerce/intelligence/processor';
const url=process.env.NORO_COMMERCE_TEST_DATABASE_URL;
if(!url||new URL(url).hostname!=='127.0.0.1'||new URL(url).pathname!=='/noro_phase1dfix')throw Error('Isolated local history database required');
const account=process.env.NORO_COMMERCE_INTELLIGENCE_ACCOUNT_ID;
if(!account)throw Error('Explicit account scope required');
async function main(){const db=new PrismaClient({datasources:{db:{url}}});try{const stores=await db.noroDataCommerceStore.findMany({where:{accountId:account},take:500,orderBy:{id:'asc'},select:{id:true}});let successes=0,failures=0;for(const s of stores){try{await processStoreIntelligence(db,account!,s.id,readLifecyclePolicy(process.env.NORO_COMMERCE_SIGNAL_LIFECYCLE_POLICY));successes++;}catch{failures++;}}console.log(JSON.stringify({classification:'LOCAL_EXISTING_HISTORY_ONLY',stores:stores.length,successes,failures}));if(failures)process.exitCode=1;}finally{await db.$disconnect();}}
main().catch(()=>{console.error('Intelligence pass failed');process.exitCode=1;});
