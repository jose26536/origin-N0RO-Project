/** Read-only repeatable evaluation of actual local case checkpoints; no model or provider call. */
import { PrismaClient } from '@prisma/client';
import { writeFile } from 'node:fs/promises';
import { assertLocalRuntime } from '../src/lib/ai-native/runtime';
import { CaseLedger } from '../src/lib/ai-native/ledger';
import { parseSkillResult } from '../src/lib/ai-native/registry';
import { evaluateCase } from '../src/lib/ai-native/evaluation';
async function main(){
 const root=assertLocalRuntime(),db=new PrismaClient({datasourceUrl:process.env.DATABASE_URL});
 try{
  const account=await db.noroDataAccount.findUniqueOrThrow({where:{email:'browser-customer@journey.invalid'}});
  const ledger=new CaseLedger(root),state=await ledger.read({tenantId:account.id,role:'OWNER'});
  for(const c of state.cases)for(const step of [...(c.previousPlans??[]).flatMap(p=>p.steps),...c.steps])if(step.result)parseSkillResult(step.result);
  const cases=state.cases.map((c,index)=>{const result=evaluateCase(c);return {anonymousCase:`LOCAL_MISSION_${String(index+1).padStart(3,'0')}`,state:c.state,objective:c.contract.objective,checks:result.checks,metrics:result.metrics,limitations:result.limitations};});
  const completed=cases.filter(c=>c.state==='VERIFIED');if(!completed.length||completed.some(c=>!Object.values(c.checks).every(Boolean)))throw Error('No fully grounded local artifact case');
  const report={mode:'ACTUAL_PERSISTED_LOCAL_CASES',modelQuality:'NOT_EVALUATED_NO_MODEL_CALLS',externalBusinessActions:0,cases,verifiedArtifactCases:completed.length,commercialOutcomes:'NOT_PROVEN',historyEvents:state.events.length};await writeFile('/private/tmp/noro-ai-native/evaluation-results.json',JSON.stringify(report,null,2));console.log(JSON.stringify({caseCount:cases.length,verifiedArtifactCases:completed.length,verifiedCaseChecks:'PASS',modelQuality:'NOT_EVALUATED',externalBusinessActions:0}));
 }finally{await db.$disconnect();}
}
main().catch(()=>{console.error('Local case evaluation blocked');process.exitCode=1;});
