import { getStore } from "../store";
import { sendWithConfiguredProvider } from "../sender";
import { buildUnsubscribeUrl } from "../unsubscribe";
import { OutreachRepository } from "./repository";
import { OutreachService } from "./service";
import { outreachReadiness } from "./readiness";
export function getOutreachService() {
  return new OutreachService(getStore(),new OutreachRepository(),outreachReadiness,async(m,r)=>{
    if(process.env.NODE_TEST_CONTEXT||process.env.NODE_ENV==="test")return {ok:false,code:"real_transport_forbidden_in_tests",retryable:false,accepted:false};
    try {
      const result=await sendWithConfiguredProvider({to:m.recipient,subject:m.subject,body:m.wireBody!,outreachControl:{accountId:m.accountId,campaignId:m.campaignId,messageId:m.id,idempotencyKey:m.idempotencyKey,unsubscribeUrl:buildUnsubscribeUrl(r.origin,m.unsubscribeToken!),replyTo:m.replyAddress??undefined,readiness:r}});
      return result.ok?{ok:true,messageId:result.messageId}:{ok:false,code:result.code,retryable:result.retryable===true,accepted:result.accepted??"UNKNOWN"};
    } catch {return {ok:false,code:"provider_outcome_unknown",retryable:false,accepted:"UNKNOWN"};}
  });
}
