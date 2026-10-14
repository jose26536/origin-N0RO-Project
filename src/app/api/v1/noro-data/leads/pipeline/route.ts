import {phase3Http} from '@/lib/noro-data/leads/phase3/http';
import {LeadPipeline} from '@/lib/noro-data/leads/phase3/pipeline';
import {DatabaseCompanySource} from '@/lib/noro-data/leads/phase3/company';
import {OutreachRepository} from '@/lib/noro-data/outreach/repository';
import {getStore} from '@/lib/noro-data/store';
import {OwnedPublicPeopleProvider} from '@/lib/noro-data/leads/phase3/owned-people';
import {hunterProvidersFromEnv} from '@/lib/noro-data/leads/phase3/hunter';
export const runtime='nodejs';
export async function POST(request:Request){const {prisma}=await import('@/lib/db');const {requireAccount}=await import('@/lib/noro-data/console-session');const repository=new OutreachRepository(),hunter=hunterProvidersFromEnv();return phase3Http(request,{store:getStore(),pipeline:new LeadPipeline(repository,new DatabaseCompanySource(prisma,repository),new OwnedPublicPeopleProvider(prisma),hunter.emails,hunter.verification),sessionAccount:request.headers.has('authorization')?null:(await requireAccount())?.id});}
