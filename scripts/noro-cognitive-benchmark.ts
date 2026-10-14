/** Read-only local ledger latency measurement; no model/customer outcome claims. */
import { performance } from 'node:perf_hooks';
import { PrismaClient } from '@prisma/client';
import { writeFile } from 'node:fs/promises';
import { CaseLedger } from '../src/lib/ai-native/ledger';
import { assertLocalRuntime } from '../src/lib/ai-native/runtime';
async function main(){const root=assertLocalRuntime(),db=new PrismaClient();try{const a=await db.noroDataAccount.findUniqueOrThrow({where:{email:'browser-customer@journey.invalid'}}),ledger=new CaseLedger(root),samples=[];for(let i=0;i<3;i++){const start=performance.now();await ledger.read({tenantId:a.id,role:'OWNER'});samples.push(Math.round(performance.now()-start));}const result={scope:'LOCAL_SINGLE_TENANT_READ_LATENCY',samplesMs:samples,commercialValue:'NOT_MEASURED'};await writeFile(`/private/tmp/noro-ai-native/cognitive/ledger-latency-${process.argv[2]??'measurement'}.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result));}finally{await db.$disconnect();}}
main().catch(()=>{console.error('Local benchmark blocked');process.exitCode=1;});
