import { cookies } from 'next/headers';
import { requireAccount } from '@/lib/noro-data/console-session';
import { accountControlReference } from '@/lib/noro-data/account-auth';
import { activeLaunchContract } from '@/lib/noro-data/billing-repository';
import { customerReadiness } from '@/lib/noro-data/customer-readiness';
import { prisma } from '@/lib/db';
import { Prisma } from '@prisma/client';

export const runtime='nodejs';
export async function GET() {
 return customerReadiness({
  account:requireAccount,reference:accountControlReference,
  identity:async accountId=>{
   if(!(await cookies()).getAll().some(c=>/^sb-.*-auth-token/.test(c.name)))return 'ABSENT';
   try {
    const {createClient}=await import('@/lib/supabase/server');const {data,error}=await (await createClient()).auth.getUser();
    if(error||!data.user?.email_confirmed_at)return 'UNVERIFIED';
    const binding=await prisma.noroDataIdempotency.findUnique({where:{id:`auth:supabase:v1:${data.user.id}`},select:{accountId:true}});
    return binding?.accountId===accountId?'MATCHED':'MISMATCH';
   }catch{return 'UNAVAILABLE';}
  },
  products:async id=>Promise.all((['verify','api','intelligence','leads'] as const).map(async product=>{
   const c=await activeLaunchContract(id,product);
   return {product,entitled:!!c,state:c?.status??'LOCKED',trialEnd:c?.status==='trialing'&&c.trialEnd?new Date(c.trialEnd*1000).toISOString():null};
  })),
  stores:async id=>{
   const [row]=await prisma.$queryRaw<{count:bigint}[]>(Prisma.sql`SELECT count(*) FROM "NoroDataCommerceStore" WHERE "accountId"=${id} AND "platform"='shopify' AND ("current"->>'publicationState' IS NULL OR "current"->>'publicationState'='VERIFIED')`);
   return Number(row.count);
  },
 });
}
