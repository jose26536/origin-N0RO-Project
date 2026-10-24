import {phase3Http} from '@/lib/noro-data/leads/phase3/http';
import {handleMcp} from '@/lib/noro-data/leads/phase3/mcp-server';
import {LeadPipeline} from '@/lib/noro-data/leads/phase3/pipeline';
import {DatabaseCompanySource} from '@/lib/noro-data/leads/phase3/company';
import {OutreachRepository} from '@/lib/noro-data/outreach/repository';
import {getStore} from '@/lib/noro-data/store';
import {resolveRequestId} from '@/lib/noro-data/http';
import {OwnedPublicPeopleProvider} from '@/lib/noro-data/leads/phase3/owned-people';
import {hunterProvidersFromEnv} from '@/lib/noro-data/leads/phase3/hunter';
export const runtime='nodejs';
async function serve(request:Request){
 const requestId=resolveRequestId(request.headers.get('x-request-id'));
 return handleMcp(request,async(action,args,authorization,rid)=>{
  const {prisma}=await import('@/lib/db');const repository=new OutreachRepository(),hunter=hunterProvidersFromEnv();
  const inner=new Request(new URL('/api/v1/noro-data/leads/pipeline',request.url),{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json','X-Request-Id':rid},body:JSON.stringify({...args,action})});
  const response=await phase3Http(inner,{store:getStore(),pipeline:new LeadPipeline(repository,new DatabaseCompanySource(prisma,repository),new OwnedPublicPeopleProvider(prisma),hunter.emails,hunter.verification),sessionAccount:null});
  return {status:response.status,body:await response.json()};
 },requestId);
}
export async function POST(request:Request){return serve(request);}
export async function GET(request:Request){return serve(request);}
