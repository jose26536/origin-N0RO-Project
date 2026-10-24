import {createHash} from 'node:crypto';
import type {PrismaClient} from '@prisma/client';
import type {HoldRecord} from '../../store';
// Existing account, hold and ledger models. All debit/hold/refund writes share one transaction.
export class AtomicOutboundCredits{
 constructor(private db:PrismaClient){}
 async reserveCredits(input:{accountId:string;credits:number;requestId:string;endpoint:string;idempotencyKey?:string}){
  if(!input.idempotencyKey||!Number.isSafeInteger(input.credits)||input.credits<=0)throw Error('atomic_credit_identity_required');const id='outbound:'+createHash('sha256').update(JSON.stringify([input.accountId,input.requestId])).digest('hex');return this.db.$transaction(async tx=>{
   const accounts=await tx.$queryRaw<{id:string;creditBalance:number;killSwitch:boolean}[]>`SELECT "id","creditBalance","killSwitch" FROM "NoroDataAccount" WHERE "id"=${input.accountId} FOR UPDATE`;const account=accounts[0];if(!account||account.killSwitch)return {ok:false as const,code:'account_unavailable'};
   const old=await tx.noroDataHold.findUnique({where:{id}});if(old){if(old.accountId!==input.accountId||old.requestId!==input.requestId||old.credits!==input.credits||old.idempotencyKey!==input.idempotencyKey)throw Error('credit_idempotency_conflict');return {ok:true as const,hold:{...old,status:old.status as HoldRecord['status'],idempotencyKey:old.idempotencyKey??undefined,createdAt:old.createdAt.toISOString()},creditBalance:account.creditBalance};}
   if(account.creditBalance<input.credits)return {ok:false as const,code:'insufficient_credits'};await tx.noroDataAccount.update({where:{id:account.id},data:{creditBalance:{decrement:input.credits}}});const hold=await tx.noroDataHold.create({data:{id,accountId:input.accountId,credits:input.credits,requestId:input.requestId,status:'held',idempotencyKey:input.idempotencyKey}});await tx.noroDataLedger.create({data:{id:id+':reserve',accountId:input.accountId,delta:-input.credits,reason:'outbound_reserve',endpoint:input.endpoint,requestId:input.requestId}});return {ok:true as const,hold:{...hold,status:'held' as const,idempotencyKey:hold.idempotencyKey??undefined,createdAt:hold.createdAt.toISOString()},creditBalance:account.creditBalance-input.credits};
  },{timeout:10000});
 }
 async settleHold(id:string){return this.transition(id,'settled');}
 async refundHold(id:string){return this.transition(id,'refunded');}
 private async transition(id:string,target:'settled'|'refunded'){return this.db.$transaction(async tx=>{const rows=await tx.$queryRaw<{id:string;accountId:string;credits:number;requestId:string;status:string}[]>`SELECT * FROM "NoroDataHold" WHERE "id"=${id} FOR UPDATE`;const hold=rows[0];if(!hold)return false;if(hold.status===target)return true;if(hold.status!=='held')return false;if(target==='refunded')await tx.noroDataAccount.update({where:{id:hold.accountId},data:{creditBalance:{increment:hold.credits}}});await tx.noroDataHold.update({where:{id},data:{status:target}});await tx.noroDataLedger.create({data:{id:id+':'+target,accountId:hold.accountId,delta:target==='refunded'?hold.credits:0,reason:target==='refunded'?'outbound_release':'outbound_provider_confirmed_sent',endpoint:'leads.outreach.sent',requestId:hold.requestId}});return true;},{timeout:10000});}
}
